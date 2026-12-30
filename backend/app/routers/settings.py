from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles
from app.core.errors import bad_request, not_found
from app.models import EmergencyContact, Hostel, User
from app.models.enums import Role
from app.schemas.misc import (ContactIn, ContactOut, ContactUpdate, GymSettings, HostelCurfew, HoursRange,
                              SettingsOut, SettingsUpdate, SlotHours)
from app.services.audit import audit
from app.services.settings_service import get_setting, set_setting

router = APIRouter(tags=["Settings"])
chief_only = require_roles(Role.CHIEF_WARDEN)


def _settings(db: Session) -> SettingsOut:
    return SettingsOut(
        visiting_hours=HoursRange(**get_setting(db, "visiting_hours")),
        gym=GymSettings(**get_setting(db, "gym")),
        doctor_hours=SlotHours(**get_setting(db, "doctor_hours")),
        counselling_hours=SlotHours(**get_setting(db, "counselling_hours")),
        hostels=[HostelCurfew(hostel_id=h.id, name=h.name, curfew_time=h.curfew_time)
                 for h in db.scalars(select(Hostel).order_by(Hostel.id))],
    )


@router.get("/settings", response_model=SettingsOut)
def get_settings(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _settings(db)


def _check_range(name: str, r: HoursRange) -> None:
    if r.start >= r.end:
        raise bad_request("INVALID_TIME_RANGE", f"{name}: start must be before end.")


@router.patch("/settings", response_model=SettingsOut)
def patch_settings(body: SettingsUpdate, user: User = Depends(chief_only), db: Session = Depends(get_db)):
    for key in ("visiting_hours", "gym", "doctor_hours", "counselling_hours"):
        val = getattr(body, key)
        if val is not None:
            if isinstance(val, HoursRange):
                _check_range(key, val)
            set_setting(db, key, val.model_dump())
    for hc in body.hostels or []:
        h = db.get(Hostel, hc.hostel_id)
        if not h:
            raise not_found("Hostel")
        h.curfew_time = hc.curfew_time
    audit(db, user.id, "SETTINGS_UPDATED", "settings", None, **body.model_dump(exclude_unset=True, mode="json"))
    db.commit()
    return _settings(db)


@router.get("/emergency-contacts", response_model=list[ContactOut])
def contacts(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(EmergencyContact).order_by(EmergencyContact.sort_order, EmergencyContact.id)
    if user.role != Role.CHIEF_WARDEN and user.hostel_id:
        stmt = stmt.where(or_(EmergencyContact.hostel_id.is_(None), EmergencyContact.hostel_id == user.hostel_id))
    elif user.role != Role.CHIEF_WARDEN:
        stmt = stmt.where(EmergencyContact.hostel_id.is_(None))
    return db.scalars(stmt).all()


@router.post("/emergency-contacts", response_model=ContactOut, status_code=201)
def add_contact(body: ContactIn, _: User = Depends(chief_only), db: Session = Depends(get_db)):
    c = EmergencyContact(**body.model_dump())
    db.add(c)
    db.commit()
    return c


@router.patch("/emergency-contacts/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, body: ContactUpdate, _: User = Depends(chief_only), db: Session = Depends(get_db)):
    c = db.get(EmergencyContact, contact_id)
    if not c:
        raise not_found("Contact")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit()
    return c


@router.delete("/emergency-contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, _: User = Depends(chief_only), db: Session = Depends(get_db)):
    c = db.get(EmergencyContact, contact_id)
    if not c:
        raise not_found("Contact")
    db.delete(c)
    db.commit()
