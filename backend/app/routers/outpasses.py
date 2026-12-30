from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles)
from app.core.errors import bad_request, forbidden, not_found
from app.core.security import QRTokenError, create_qr_token, decode_qr_token
from app.core.timeutil import IST, now_utc, to_ist
from app.models import GateLog, Guardian, Hostel, Outpass, StudentProfile, UsedQrToken, User
from app.models.enums import GateDirection, GateKind, GateResult, OutpassStatus, OutpassType, RequestDecision, Role
from app.schemas.common import Page, UserBrief
from app.schemas.outpass import (GateLogOut, GateScanIn, GateScanOut, OnMyWayIn, OutpassDecision, OutpassIn,
                                 OutpassOut, QrOut)
from app.services.audit import audit
from app.services.notify import notify, send_sms, wardens_of
from app.services.outpass_rules import GATE_EARLY_MINUTES, validate_new_outpass
from datetime import timedelta

router = APIRouter(tags=["Outpass & gate"])
managers = require_roles(Role.WARDEN, Role.CHIEF_WARDEN)


def _get(db: Session, outpass_id: int) -> Outpass:
    op = db.get(Outpass, outpass_id)
    if not op:
        raise not_found("Outpass")
    return op


def _fmt(dt) -> str:
    return to_ist(dt).strftime("%d %b %H:%M")


@router.post("/outpasses", response_model=OutpassOut, status_code=201)
def apply(body: OutpassIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    hostel = db.get(Hostel, user.hostel_id)
    validate_new_outpass(db, user.id, hostel, body.type, body.start_at, body.end_at)
    op = Outpass(student_id=user.id, hostel_id=user.hostel_id, type=body.type, start_at=body.start_at,
                 end_at=body.end_at, destination=body.destination, reason=body.reason)
    db.add(op)
    db.flush()
    notify(db, wardens_of(db, user.hostel_id), "OUTPASS_REQUESTED", f"{body.type.title()} outpass request",
           f"{user.full_name} → {body.destination} ({_fmt(body.start_at)} – {_fmt(body.end_at)})", "outpass", op.id)
    db.commit()
    return op


@router.get("/outpasses", response_model=Page[OutpassOut])
def list_outpasses(status: OutpassStatus | None = None, mine: bool = False, hostel_id: int | None = None,
                   student_id: int | None = None, params: PageParams = Depends(page_params),
                   user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Outpass).order_by(Outpass.start_at.desc())
    if user.role == Role.STUDENT or mine:
        stmt = stmt.where(Outpass.student_id == user.id)
    elif user.role in (Role.WARDEN, Role.GUARD):
        stmt = stmt.where(Outpass.hostel_id == user.hostel_id)
    elif user.role == Role.CHIEF_WARDEN:
        if hostel_id:
            stmt = stmt.where(Outpass.hostel_id == hostel_id)
    else:
        raise forbidden()
    if student_id and user.role != Role.STUDENT:
        stmt = stmt.where(Outpass.student_id == student_id)
    if status:
        stmt = stmt.where(Outpass.status == status)
    return paginate(db, stmt, params)


@router.get("/outpasses/{outpass_id}", response_model=OutpassOut)
def get_outpass(outpass_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    if user.role == Role.STUDENT:
        if op.student_id != user.id:
            raise forbidden()
    else:
        ensure_hostel_access(user, op.hostel_id)
    return op


@router.patch("/outpasses/{outpass_id}/decision", response_model=OutpassOut)
def decide(outpass_id: int, body: OutpassDecision, user: User = Depends(managers), db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    ensure_hostel_access(user, op.hostel_id)
    if op.status != OutpassStatus.PENDING:
        raise bad_request("INVALID_STATUS", f"Only pending outpasses can be decided (this one is {op.status}).")
    if body.decision == RequestDecision.APPROVE:
        if op.type == OutpassType.HOME and not op.guardian_confirmed:
            raise bad_request("GUARDIAN_NOT_CONFIRMED", "Call the guardian and mark 'guardian confirmed' first.")
        if op.end_at <= now_utc():
            raise bad_request("OUTPASS_EXPIRED", "This outpass has already ended.")
        op.status = OutpassStatus.APPROVED
    else:
        op.status = OutpassStatus.REJECTED
    op.decided_by, op.decided_at, op.decision_note = user.id, now_utc(), body.note
    audit(db, user.id, f"OUTPASS_{op.status}", "outpass", op.id, note=body.note)
    notify(db, [op.student_id], "OUTPASS_DECIDED", f"Outpass {op.status.lower()}", body.note or "", "outpass", op.id)
    db.commit()
    return op


@router.post("/outpasses/{outpass_id}/guardian-confirm", response_model=OutpassOut)
def guardian_confirm(outpass_id: int, user: User = Depends(managers), db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    ensure_hostel_access(user, op.hostel_id)
    if op.status not in (OutpassStatus.PENDING, OutpassStatus.APPROVED):
        raise bad_request("INVALID_STATUS", "Guardian can only be confirmed for pending or approved outpasses.")
    op.guardian_confirmed, op.guardian_confirmed_by, op.guardian_confirmed_at = True, user.id, now_utc()
    guardians = db.scalars(select(Guardian).where(Guardian.student_id == op.student_id,
                                                  Guardian.approved.is_(True))).all()
    for g in guardians:
        send_sms(db, g.phone, f"HMV Hostel: {op.student.full_name} has a {op.type.lower()} outpass to "
                              f"{op.destination} from {_fmt(op.start_at)} to {_fmt(op.end_at)}.")
    audit(db, user.id, "OUTPASS_GUARDIAN_CONFIRMED", "outpass", op.id, sms_sent=len(guardians))
    notify(db, [op.student_id], "OUTPASS_GUARDIAN_CONFIRMED", "Guardian confirmed", "", "outpass", op.id)
    db.commit()
    return op


@router.post("/outpasses/{outpass_id}/cancel", response_model=OutpassOut)
def cancel(outpass_id: int, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    if op.student_id != user.id:
        raise forbidden()
    if op.status not in (OutpassStatus.PENDING, OutpassStatus.APPROVED):
        raise bad_request("INVALID_STATUS", "You can only cancel a pending or approved outpass.")
    op.status = OutpassStatus.CANCELLED
    notify(db, wardens_of(db, op.hostel_id), "OUTPASS_CANCELLED", "Outpass cancelled",
           f"{user.full_name} cancelled her outpass.", "outpass", op.id)
    db.commit()
    return op


@router.post("/outpasses/{outpass_id}/on-my-way", response_model=OutpassOut)
def on_my_way(outpass_id: int, body: OnMyWayIn, user: User = Depends(require_roles(Role.STUDENT)),
              db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    if op.student_id != user.id:
        raise forbidden()
    if op.status not in (OutpassStatus.OUT, OutpassStatus.LATE):
        raise bad_request("INVALID_STATUS", "You can only do this while you are out.")
    if body.eta < now_utc() - timedelta(minutes=1):
        raise bad_request("INVALID_ETA", "ETA must be in the future.", {"eta": "In the past"})
    op.eta, op.on_my_way_at = body.eta, now_utc()
    notify(db, wardens_of(db, op.hostel_id), "OUTPASS_ON_MY_WAY", f"{user.full_name} is on her way",
           f"ETA {to_ist(body.eta).strftime('%H:%M')}", "outpass", op.id)
    db.commit()
    return op


@router.get("/outpasses/{outpass_id}/qr", response_model=QrOut)
def qr(outpass_id: int, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    op = _get(db, outpass_id)
    if op.student_id != user.id:
        raise forbidden()
    if op.status not in (OutpassStatus.APPROVED, OutpassStatus.OUT, OutpassStatus.LATE):
        raise bad_request("NOT_APPROVED", "A QR code is only available for an approved outpass.")
    token, _, exp = create_qr_token(op.id, op.hostel_id)
    return QrOut(token=token, expires_at=exp)


# ---------------- gate ----------------
def _log(db, guard: User, direction, result, reason, op: Outpass | None) -> None:
    db.add(GateLog(hostel_id=guard.hostel_id, guard_id=guard.id, kind=GateKind.OUTPASS, direction=direction,
                   result=result, reason=reason, outpass_id=op.id if op else None,
                   student_id=op.student_id if op else None))


@router.post("/gate/scan", response_model=GateScanOut)
def scan(body: GateScanIn, guard: User = Depends(require_roles(Role.GUARD)), db: Session = Depends(get_db)):
    op: Outpass | None = None

    def deny(reason: str) -> GateScanOut:
        _log(db, guard, body.direction, GateResult.DENIED, reason, op)
        db.commit()
        return GateScanOut(result=GateResult.DENIED, reason=reason,
                           student=UserBrief.model_validate(op.student) if op else None,
                           outpass_id=op.id if op else None)

    try:
        payload = decode_qr_token(body.token)
    except QRTokenError as e:
        return deny(e.reason)
    op = db.get(Outpass, payload["op"])
    if not op:
        return deny("INVALID_TOKEN")
    if op.hostel_id != guard.hostel_id or payload.get("h") != guard.hostel_id:
        return deny("WRONG_HOSTEL")
    if db.scalar(select(UsedQrToken.id).where(UsedQrToken.jti == payload["jti"])):
        return deny("TOKEN_ALREADY_USED")
    now = now_utc()
    if body.direction == GateDirection.OUT:
        if op.status in (OutpassStatus.OUT, OutpassStatus.LATE, OutpassStatus.RETURNED):
            return deny("ALREADY_USED")
        if op.status != OutpassStatus.APPROVED:
            return deny("NOT_APPROVED")
        if now < op.start_at - timedelta(minutes=GATE_EARLY_MINUTES) or now > op.end_at:
            return deny("OUTSIDE_TIME_WINDOW")
        op.status, op.out_at = OutpassStatus.OUT, now
        reason = "Exit recorded"
    else:
        if op.status == OutpassStatus.RETURNED:
            return deny("ALREADY_USED")
        if op.status not in (OutpassStatus.OUT, OutpassStatus.LATE):
            return deny("NOT_OUT")
        was_late = op.status == OutpassStatus.LATE or now > op.end_at
        op.status, op.in_at = OutpassStatus.RETURNED, now
        reason = "Return recorded (late)" if was_late else "Return recorded"
        notify(db, wardens_of(db, op.hostel_id), "OUTPASS_RETURNED", f"{op.student.full_name} is back",
               reason, "outpass", op.id)
    try:
        db.add(UsedQrToken(jti=payload["jti"], outpass_id=op.id))
        db.flush()
    except IntegrityError:
        db.rollback()
        op = db.get(Outpass, payload["op"])
        return deny("TOKEN_ALREADY_USED")
    _log(db, guard, body.direction, GateResult.ALLOWED, reason, op)
    notify(db, [op.student_id], "GATE_SCAN", reason, f"{body.direction} at {to_ist(now).strftime('%H:%M')}",
           "outpass", op.id)
    db.commit()
    return GateScanOut(result=GateResult.ALLOWED, reason=reason, student=UserBrief.model_validate(op.student),
                       outpass_id=op.id)


@router.get("/gate/logs", response_model=Page[GateLogOut])
def gate_logs(hostel_id: int | None = None, params: PageParams = Depends(page_params),
              user: User = Depends(require_roles(Role.GUARD, Role.WARDEN, Role.CHIEF_WARDEN)),
              db: Session = Depends(get_db)):
    stmt = select(GateLog).order_by(GateLog.created_at.desc(), GateLog.id.desc())
    if user.role != Role.CHIEF_WARDEN:
        hostel_id = user.hostel_id
    if hostel_id:
        stmt = stmt.where(GateLog.hostel_id == hostel_id)
    return paginate(db, stmt, params)
