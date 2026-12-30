from datetime import date as Date
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, require_roles
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.timeutil import ist_at, now_utc, parse_hhmm, to_ist, today_ist
from app.models import Appointment, CareRequest, User
from app.models.enums import AppointmentStatus, AppointmentType, CareRequestKind, Facility, Role
from app.schemas.common import UserBrief
from app.schemas.misc import (AppointmentIn, AppointmentOut, AppointmentUpdate, CareRequestIn, CareRequestOut,
                              CareRequestUpdate, MedicalRequestsOut, SlotOut)
from app.services.notify import notify, staff_of
from app.services.rooms import room_label
from app.services.settings_service import get_setting

router = APIRouter(prefix="/medical", tags=["Health & care"])
FACILITY_FOR = {AppointmentType.DOCTOR: Facility.MEDICAL, AppointmentType.COUNSELLOR: Facility.COUNSELLING}
HOURS_KEY = {AppointmentType.DOCTOR: "doctor_hours", AppointmentType.COUNSELLOR: "counselling_hours"}
CARE_LABEL = {CareRequestKind.CARE_KIT: "Care kit", CareRequestKind.FIRST_AID: "First aid"}


def slot_times(db: Session, type_: AppointmentType, d: Date) -> list[datetime]:
    cfg = get_setting(db, HOURS_KEY[type_])
    start, end = ist_at(d, parse_hhmm(cfg["start"])), ist_at(d, parse_hhmm(cfg["end"]))
    step = timedelta(minutes=int(cfg["slot_minutes"]))
    out, t = [], start
    while t + step <= end:
        out.append(t)
        t += step
    return out


def _appt_out(a: Appointment, viewer: User) -> AppointmentOut:
    # the reason is only for the student and the matching staff (counselling reasons never reach medical staff)
    can_read = viewer.id == a.student_id or (viewer.role == Role.STAFF and viewer.facility == FACILITY_FOR[a.type])
    return AppointmentOut(id=a.id, student=UserBrief.model_validate(a.student), type=a.type, slot=a.slot_at,
                          reason=a.reason if can_read else None, status=a.status, staff_note=a.staff_note,
                          created_at=a.created_at)


def _care_out(c: CareRequest) -> CareRequestOut:
    return CareRequestOut(id=c.id, kind=c.kind, label=CARE_LABEL[CareRequestKind(c.kind)],
                          student=UserBrief.model_validate(c.student), room_label=c.room_label,
                          note=c.note if c.kind == CareRequestKind.FIRST_AID else None,  # care kit: no details
                          status=c.status, created_at=c.created_at, updated_at=c.updated_at)


@router.get("/slots", response_model=list[SlotOut])
def slots(type: AppointmentType, date: Date | None = None, _: User = Depends(get_current_user),
          db: Session = Depends(get_db)):
    d = date or today_ist()
    times = slot_times(db, type, d)
    taken = set(db.scalars(select(Appointment.slot_at).where(Appointment.type == type, Appointment.slot_at.in_(times),
                                                             Appointment.status == AppointmentStatus.BOOKED)))
    now = now_utc()
    return [SlotOut(slot=t, available=t not in taken and t > now) for t in times]


@router.post("/appointments", response_model=AppointmentOut, status_code=201)
def book(body: AppointmentIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    slot = body.slot.replace(second=0, microsecond=0)
    if slot not in slot_times(db, body.type, to_ist(slot).date()):
        raise bad_request("INVALID_SLOT", "Choose one of the listed visiting-hour slots.", {"slot": "Invalid slot"})
    if slot <= now_utc():
        raise bad_request("SLOT_PASSED", "This slot is in the past.")
    if db.scalar(select(Appointment.id).where(Appointment.type == body.type, Appointment.slot_at == slot,
                                              Appointment.status == AppointmentStatus.BOOKED)):
        raise conflict("SLOT_TAKEN", "This slot is already booked.")
    if db.scalar(select(Appointment.id).where(Appointment.student_id == user.id, Appointment.type == body.type,
                                              Appointment.status == AppointmentStatus.BOOKED,
                                              Appointment.slot_at > now_utc())):
        raise conflict("APPOINTMENT_EXISTS", "You already have an upcoming appointment of this type.")
    a = Appointment(student_id=user.id, type=body.type, slot_at=slot, reason=body.reason)
    db.add(a)
    db.flush()
    who = "Counselling" if body.type == AppointmentType.COUNSELLOR else "Doctor"
    notify(db, staff_of(db, FACILITY_FOR[body.type]), "APPOINTMENT_BOOKED", f"{who} appointment booked",
           f"{user.full_name}", "appointment", a.id)
    db.commit()
    return _appt_out(a, user)


@router.patch("/appointments/{appointment_id}", response_model=AppointmentOut)
def update_appointment(appointment_id: int, body: AppointmentUpdate, user: User = Depends(get_current_user),
                       db: Session = Depends(get_db)):
    a = db.get(Appointment, appointment_id)
    if not a:
        raise not_found("Appointment")
    is_owner = user.id == a.student_id
    is_staff = user.role == Role.STAFF and user.facility == FACILITY_FOR[a.type]
    if not (is_owner or is_staff):
        raise forbidden()
    if a.status != AppointmentStatus.BOOKED:
        raise bad_request("INVALID_STATUS", "This appointment is already closed.")
    if is_owner and not is_staff and body.status != AppointmentStatus.CANCELLED:
        raise forbidden("You can only cancel your appointment.")
    a.status = body.status
    if body.note is not None and is_staff:
        a.staff_note = body.note
    if not is_owner:
        notify(db, [a.student_id], "APPOINTMENT_STATUS", f"Appointment {body.status.lower()}", "",
               "appointment", a.id)
    db.commit()
    return _appt_out(a, user)


@router.post("/care-requests", response_model=CareRequestOut, status_code=201)
def care_request(body: CareRequestIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    c = CareRequest(student_id=user.id, hostel_id=user.hostel_id, kind=body.kind,
                    note="" if body.kind == CareRequestKind.CARE_KIT else body.note,
                    room_label=room_label(db, user.id))
    db.add(c)
    db.flush()
    notify(db, staff_of(db, Facility.MEDICAL), "CARE_REQUEST", CARE_LABEL[body.kind],
           f"Deliver to {c.room_label or 'student'} ({user.hostel_name})", "care_request", c.id)
    db.commit()
    return _care_out(c)


@router.patch("/care-requests/{request_id}", response_model=CareRequestOut)
def update_care(request_id: int, body: CareRequestUpdate,
                user: User = Depends(require_roles(Role.STAFF)), db: Session = Depends(get_db)):
    if user.facility != Facility.MEDICAL:
        raise forbidden()
    c = db.get(CareRequest, request_id)
    if not c:
        raise not_found("Request")
    c.status, c.handled_by, c.updated_at = body.status, user.id, now_utc()
    notify(db, [c.student_id], "CARE_REQUEST_STATUS", f"{CARE_LABEL[CareRequestKind(c.kind)]}: "
           f"{body.status.replace('_', ' ').lower()}", "", "care_request", c.id)
    db.commit()
    return _care_out(c)


@router.get("/requests", response_model=MedicalRequestsOut)
def list_requests(status: str | None = None, params: PageParams = Depends(page_params),
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Student: her own. MEDICAL staff: doctor appointments + care/first-aid requests.
    COUNSELLING staff: counsellor appointments only. Nobody else."""
    a_stmt = select(Appointment).order_by(Appointment.slot_at.desc())
    c_stmt = select(CareRequest).order_by(CareRequest.created_at.desc())
    if user.role == Role.STUDENT:
        a_stmt = a_stmt.where(Appointment.student_id == user.id)
        c_stmt = c_stmt.where(CareRequest.student_id == user.id)
    elif user.role == Role.STAFF and user.facility == Facility.MEDICAL:
        a_stmt = a_stmt.where(Appointment.type == AppointmentType.DOCTOR)
    elif user.role == Role.STAFF and user.facility == Facility.COUNSELLING:
        a_stmt = a_stmt.where(Appointment.type == AppointmentType.COUNSELLOR)
        c_stmt = None
    else:
        raise forbidden()
    if status:
        a_stmt = a_stmt.where(Appointment.status == status)
        if c_stmt is not None:
            c_stmt = c_stmt.where(CareRequest.status == status)

    def page(stmt):
        if stmt is None:
            return [], 0
        total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
        return db.scalars(stmt.offset(params.offset).limit(params.page_size)).all(), total

    appts, ta = page(a_stmt)
    cares, tc = page(c_stmt)
    return MedicalRequestsOut(appointments=[_appt_out(a, user) for a in appts],
                              care_requests=[_care_out(c) for c in cares], total_appointments=ta,
                              total_care_requests=tc, page=params.page, page_size=params.page_size)
