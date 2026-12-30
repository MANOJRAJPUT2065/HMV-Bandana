from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles)
from app.core.errors import bad_request, forbidden, not_found
from app.core.timeutil import now_utc
from app.core.ws import hub
from app.models import SOSAlert, User
from app.models.enums import Role, SOSStatus
from app.schemas.common import Page
from app.schemas.safety import SOSIn, SOSOut, SOSUpdate
from app.services.audit import audit
from app.services.notify import chiefs, guards_of, notify, wardens_of
from app.services.rooms import room_label

router = APIRouter(tags=["SOS"])


def sos_event(a: SOSAlert) -> dict:
    return SOSOut.model_validate(a).model_dump(mode="json")


@router.post("/sos", response_model=SOSOut, status_code=201)
def raise_sos(body: SOSIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    a = SOSAlert(student_id=user.id, hostel_id=user.hostel_id, room_label=room_label(db, user.id), note=body.note)
    db.add(a)
    db.flush()
    audit(db, user.id, "SOS_RAISED", "sos", a.id, note=body.note)
    where = a.room_label or "room not allotted"
    notify(db, wardens_of(db, user.hostel_id) + guards_of(db, user.hostel_id) + chiefs(db), "SOS_NEW",
           f"SOS: {user.full_name} ({user.hostel_name})", f"{where}. {body.note}".strip(), "sos", a.id)
    db.commit()
    hub.publish("SOS_NEW", sos_event(a), a.hostel_id)
    return a


@router.get("/sos", response_model=Page[SOSOut])
def list_sos(status: SOSStatus | None = None, hostel_id: int | None = None, params: PageParams = Depends(page_params),
             user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(SOSAlert).order_by(SOSAlert.created_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(SOSAlert.student_id == user.id)
    elif user.role in (Role.WARDEN, Role.GUARD):
        stmt = stmt.where(SOSAlert.hostel_id == user.hostel_id)
    elif user.role == Role.CHIEF_WARDEN:
        if hostel_id:
            stmt = stmt.where(SOSAlert.hostel_id == hostel_id)
    else:
        raise forbidden()
    if status:
        stmt = stmt.where(SOSAlert.status == status)
    return paginate(db, stmt, params)


@router.patch("/sos/{sos_id}", response_model=SOSOut)
def update_sos(sos_id: int, body: SOSUpdate,
               user: User = Depends(require_roles(Role.WARDEN, Role.GUARD, Role.CHIEF_WARDEN)),
               db: Session = Depends(get_db)):
    a = db.get(SOSAlert, sos_id)
    if not a:
        raise not_found("SOS alert")
    ensure_hostel_access(user, a.hostel_id)
    now = now_utc()
    if body.status == SOSStatus.ACKNOWLEDGED:
        if a.status != SOSStatus.OPEN:
            raise bad_request("INVALID_STATUS", f"Only an open alert can be acknowledged (this one is {a.status}).")
        a.status, a.acknowledged_by, a.acknowledged_at, a.acknowledge_note = body.status, user.id, now, body.note
    elif body.status == SOSStatus.RESOLVED:
        if a.status == SOSStatus.RESOLVED:
            raise bad_request("INVALID_STATUS", "This alert is already resolved.")
        if a.status == SOSStatus.OPEN:  # resolving directly also records the acknowledgement
            a.acknowledged_by, a.acknowledged_at = user.id, now
        a.status, a.resolved_by, a.resolved_at, a.resolve_note = body.status, user.id, now, body.note
    else:
        raise bad_request("INVALID_STATUS", "Status must be ACKNOWLEDGED or RESOLVED.")
    audit(db, user.id, f"SOS_{body.status}", "sos", a.id, note=body.note)
    notify(db, [a.student_id], "SOS_UPDATED", f"Your SOS was {body.status.lower()}",
           f"By {user.full_name}. {body.note or ''}".strip(), "sos", a.id)
    db.commit()
    hub.publish("SOS_UPDATED", sos_event(a), a.hostel_id)
    return a
