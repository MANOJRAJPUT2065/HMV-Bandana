from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles)
from app.core.errors import AppError, bad_request, forbidden, not_found
from app.core.security import random_digits
from app.core.timeutil import ist_at, now_utc, parse_hhmm, to_ist, today_ist
from app.models import GateLog, Guardian, Visit, User
from app.models.enums import GateDirection, GateKind, GateResult, Role, VisitStatus
from app.schemas.common import Page
from app.schemas.safety import CheckInIn, VisitIn, VisitOut, VisitUpdate
from app.services.notify import notify, wardens_of
from app.services.settings_service import get_setting

router = APIRouter(tags=["Visitors"])


def _out(v: Visit, viewer: User) -> VisitOut:
    out = VisitOut.model_validate(v)
    if viewer.id != v.student_id:
        out.visit_code = None  # only the student sees (and shares) the code
    return out


def _hours(db: Session) -> tuple:
    h = get_setting(db, "visiting_hours")
    return parse_hhmm(h["start"]), parse_hhmm(h["end"]), h


@router.post("/visits", response_model=VisitOut, status_code=201)
def request_visit(body: VisitIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    g = db.get(Guardian, body.guardian_id)
    if not g or g.student_id != user.id:
        raise bad_request("NOT_APPROVED_GUARDIAN", "Only your approved guardians can visit.")
    if not g.approved:
        raise bad_request("NOT_APPROVED_GUARDIAN", "This guardian is not approved yet by your warden.")
    start, end, h = _hours(db)
    local = to_ist(body.scheduled_at)
    if not (start <= local.time() < end):
        raise bad_request("OUTSIDE_VISITING_HOURS", f"Visiting hours are {h['start']} to {h['end']}.",
                          {"scheduled_at": "Outside visiting hours"})
    if body.scheduled_at < now_utc():
        raise bad_request("START_IN_PAST", "Choose a future time.", {"scheduled_at": "In the past"})
    v = Visit(student_id=user.id, hostel_id=user.hostel_id, guardian_id=g.id, scheduled_at=body.scheduled_at,
              purpose=body.purpose)
    db.add(v)
    db.flush()
    notify(db, wardens_of(db, user.hostel_id), "VISIT_REQUESTED", "Visit request",
           f"{user.full_name}: {g.name} ({g.relation}) on {local.strftime('%d %b %H:%M')}", "visit", v.id)
    db.commit()
    return _out(v, user)


@router.get("/visits", response_model=Page[VisitOut])
def list_visits(status: VisitStatus | None = None, today: bool = False, hostel_id: int | None = None,
                params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    stmt = select(Visit).order_by(Visit.scheduled_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(Visit.student_id == user.id)
    elif user.role in (Role.WARDEN, Role.GUARD):
        stmt = stmt.where(Visit.hostel_id == user.hostel_id)
    elif user.role == Role.CHIEF_WARDEN:
        if hostel_id:
            stmt = stmt.where(Visit.hostel_id == hostel_id)
    else:
        raise forbidden()
    if status:
        stmt = stmt.where(Visit.status == status)
    if today:
        d = today_ist()
        stmt = stmt.where(Visit.scheduled_at >= ist_at(d, parse_hhmm("00:00")),
                          Visit.scheduled_at < ist_at(d + timedelta(days=1), parse_hhmm("00:00")))
    return paginate(db, stmt, params, lambda v: _out(v, user))


def _unique_code(db: Session) -> str:
    for _ in range(20):
        code = random_digits(6)
        if not db.scalar(select(Visit.id).where(Visit.visit_code == code,
                                                Visit.status.in_((VisitStatus.APPROVED, VisitStatus.CHECKED_IN)))):
            return code
    raise AppError(409, "CODE_GENERATION_FAILED", "Please try again.")


@router.patch("/visits/{visit_id}", response_model=VisitOut)
def update_visit(visit_id: int, body: VisitUpdate, user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    """Warden approves/refuses a request. Guard may refuse an approved visitor after the in-person ID check."""
    v = db.get(Visit, visit_id)
    if not v:
        raise not_found("Visit")
    if user.role not in (Role.WARDEN, Role.CHIEF_WARDEN, Role.GUARD):
        raise forbidden()
    ensure_hostel_access(user, v.hostel_id)
    if body.status not in (VisitStatus.APPROVED, VisitStatus.REFUSED):
        raise bad_request("INVALID_STATUS", "Status must be APPROVED or REFUSED. Use check-in/check-out for the rest.")
    if user.role == Role.GUARD:
        if body.status != VisitStatus.REFUSED or v.status != VisitStatus.APPROVED:
            raise forbidden("Guards can only refuse an approved visitor at the gate.")
        db.add(GateLog(hostel_id=v.hostel_id, guard_id=user.id, kind=GateKind.VISIT, direction=GateDirection.IN,
                       result=GateResult.DENIED, reason=f"VISITOR_REFUSED: {body.note or 'ID check failed'}",
                       visit_id=v.id, student_id=v.student_id))
    elif v.status != VisitStatus.REQUESTED:
        raise bad_request("ALREADY_DECIDED", "This visit request has already been decided.")
    v.status = body.status
    v.note = body.note
    v.decided_by, v.decided_at = user.id, now_utc()
    if body.status == VisitStatus.APPROVED:
        v.visit_code = _unique_code(db)
        msg = f"Share code {v.visit_code} with {v.guardian.name}. They must bring a photo ID."
    else:
        msg = body.note or "Your visit request was refused."
    notify(db, [v.student_id], "VISIT_DECIDED", f"Visit {body.status.lower()}", msg, "visit", v.id)
    db.commit()
    return _out(v, user)


@router.post("/visits/check-in", response_model=VisitOut)
def check_in(body: CheckInIn, guard: User = Depends(require_roles(Role.GUARD)), db: Session = Depends(get_db)):
    def refuse(code: str, message: str, v: Visit | None = None):
        db.add(GateLog(hostel_id=guard.hostel_id, guard_id=guard.id, kind=GateKind.VISIT, direction=GateDirection.IN,
                       result=GateResult.DENIED, reason=code, visit_id=v.id if v else None,
                       student_id=v.student_id if v else None))
        db.commit()
        raise bad_request(code, message)

    v = db.scalar(select(Visit).where(Visit.visit_code == body.visit_code).order_by(Visit.id.desc()))
    if not v:
        refuse("VISIT_CODE_INVALID", "No visit found for this code. Visitor refused.")
    if v.hostel_id != guard.hostel_id:
        refuse("WRONG_HOSTEL", "This visit is for another hostel. Visitor refused.", v)
    if v.status == VisitStatus.CHECKED_IN:
        refuse("ALREADY_CHECKED_IN", "This visitor is already checked in.", v)
    if v.status != VisitStatus.APPROVED:
        refuse("VISIT_NOT_APPROVED", f"This visit is {v.status}. Visitor refused.", v)
    start, end, h = _hours(db)
    now_local = to_ist(now_utc())
    if to_ist(v.scheduled_at).date() != now_local.date():
        refuse("WRONG_DATE", "This visit is not scheduled for today. Visitor refused.", v)
    if not (start <= now_local.time() < end):
        refuse("OUTSIDE_VISITING_HOURS", f"Visiting hours are {h['start']} to {h['end']}. Visitor refused.", v)
    v.status, v.checked_in_at, v.checked_in_by = VisitStatus.CHECKED_IN, now_utc(), guard.id
    db.add(GateLog(hostel_id=guard.hostel_id, guard_id=guard.id, kind=GateKind.VISIT, direction=GateDirection.IN,
                   result=GateResult.ALLOWED, reason=f"Visitor {v.guardian.name} to visitor lounge",
                   visit_id=v.id, student_id=v.student_id))
    notify(db, [v.student_id], "VISIT_CHECKED_IN", f"{v.guardian.name} has arrived",
           "Please come to the visitor lounge.", "visit", v.id)
    db.commit()
    return _out(v, guard)


@router.post("/visits/{visit_id}/check-out", response_model=VisitOut)
def check_out(visit_id: int, guard: User = Depends(require_roles(Role.GUARD)), db: Session = Depends(get_db)):
    v = db.get(Visit, visit_id)
    if not v:
        raise not_found("Visit")
    ensure_hostel_access(guard, v.hostel_id)
    if v.status != VisitStatus.CHECKED_IN:
        raise bad_request("NOT_CHECKED_IN", "This visitor is not checked in.")
    v.status, v.checked_out_at = VisitStatus.CHECKED_OUT, now_utc()
    db.add(GateLog(hostel_id=guard.hostel_id, guard_id=guard.id, kind=GateKind.VISIT, direction=GateDirection.OUT,
                   result=GateResult.ALLOWED, reason=f"Visitor {v.guardian.name} left", visit_id=v.id,
                   student_id=v.student_id))
    db.commit()
    return _out(v, guard)
