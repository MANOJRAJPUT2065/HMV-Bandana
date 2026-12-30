from datetime import date as Date
from datetime import time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, paginate, require_roles, require_staff
from app.core.errors import AppError, bad_request, conflict, forbidden, not_found
from app.core.timeutil import ist_at, now_utc, to_ist, today_ist
from app.models import GymBooking, GymSlot, StudentProfile, User
from app.models.enums import AttendanceStatus, Facility, GymBookingStatus, Role
from app.schemas.common import Page
from app.schemas.mess_gym import GymAttendanceIn, GymBookingIn, GymBookingOut, GymSlotOut
from app.services.notify import notify
from app.services.settings_service import get_setting

router = APIRouter(prefix="/gym", tags=["Gym"])
gym_staff = require_staff(Facility.GYM)
SLOT_HOURS = (6, 7, 17, 18, 19)  # 06-08 and 17-20, 1-hour slots
NO_SHOW_LIMIT, NO_SHOW_WINDOW_DAYS, BLOCK_DAYS = 3, 30, 7
CANCEL_BEFORE = timedelta(hours=1)
ACTIVE = (GymBookingStatus.BOOKED, GymBookingStatus.ATTENDED, GymBookingStatus.NO_SHOW)


def ensure_slots(db: Session, d: Date) -> list[GymSlot]:
    existing = db.scalars(select(GymSlot).where(GymSlot.date == d).order_by(GymSlot.start_at)).all()
    if len(existing) == len(SLOT_HOURS):
        return list(existing)
    cfg = get_setting(db, "gym")
    have = {to_ist(s.start_at).hour for s in existing}
    for h in SLOT_HOURS:
        if h not in have:
            db.add(GymSlot(date=d, start_at=ist_at(d, time(h)), end_at=ist_at(d, time(h + 1)),
                           capacity=int(cfg["capacity"]), trainer_name=cfg["trainer_name"]))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
    return list(db.scalars(select(GymSlot).where(GymSlot.date == d).order_by(GymSlot.start_at)))


def _booked(db: Session, slot_id: int) -> int:
    return db.scalar(select(func.count(GymBooking.id)).where(GymBooking.slot_id == slot_id,
                                                             GymBooking.status.in_(ACTIVE))) or 0


def _booking_out(b: GymBooking) -> GymBookingOut:
    return GymBookingOut(id=b.id, slot_id=b.slot_id, student=b.student, date=b.date, status=b.status,
                         start_at=b.slot.start_at, end_at=b.slot.end_at, created_at=b.created_at)


@router.get("/slots", response_model=list[GymSlotOut])
def slots(date: Date | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = date or today_ist()
    if d > today_ist() + timedelta(days=14):
        raise bad_request("TOO_FAR_AHEAD", "Slots can be viewed up to 14 days ahead.")
    out = []
    mine = {}
    if user.role == Role.STUDENT:
        mine = {b.slot_id: b.id for b in db.scalars(select(GymBooking).where(
            GymBooking.student_id == user.id, GymBooking.date == d, GymBooking.status == GymBookingStatus.BOOKED))}
    for s in ensure_slots(db, d):
        booked = _booked(db, s.id)
        out.append(GymSlotOut(id=s.id, date=s.date, start_at=s.start_at, end_at=s.end_at, capacity=s.capacity,
                              booked=booked, available=max(0, s.capacity - booked), trainer_name=s.trainer_name,
                              my_booking_id=mine.get(s.id)))
    return out


@router.post("/bookings", response_model=GymBookingOut, status_code=201)
def book(body: GymBookingIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    slot = db.get(GymSlot, body.slot_id)
    if not slot:
        raise not_found("Gym slot")
    profile = db.get(StudentProfile, user.id)
    if profile and profile.gym_blocked_until and profile.gym_blocked_until > now_utc():
        until = to_ist(profile.gym_blocked_until).strftime("%d %b %H:%M")
        raise AppError(403, "GYM_BLOCKED", f"Bookings are blocked until {until} after 3 no-shows.")
    if slot.start_at <= now_utc():
        raise bad_request("SLOT_STARTED", "This slot has already started.")
    if db.scalar(select(GymBooking.id).where(GymBooking.student_id == user.id, GymBooking.date == slot.date,
                                             GymBooking.status.in_(ACTIVE))):
        raise conflict("GYM_DAILY_LIMIT", "You can book only one gym slot per day.")
    if _booked(db, slot.id) >= slot.capacity:
        raise conflict("SLOT_FULL", "This slot is full.")
    b = GymBooking(slot_id=slot.id, student_id=user.id, date=slot.date)
    db.add(b)
    db.commit()
    return _booking_out(b)


@router.get("/bookings", response_model=Page[GymBookingOut])
def list_bookings(date: Date | None = None, slot_id: int | None = None, params: PageParams = Depends(page_params),
                  user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(GymBooking).join(GymSlot).order_by(GymSlot.start_at.desc(), GymBooking.id)
    if user.role == Role.STUDENT:
        stmt = stmt.where(GymBooking.student_id == user.id)
    elif not (user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.GYM)):
        raise forbidden()
    if date:
        stmt = stmt.where(GymBooking.date == date)
    if slot_id:
        stmt = stmt.where(GymBooking.slot_id == slot_id)
    return paginate(db, stmt, params, _booking_out)


@router.delete("/bookings/{booking_id}", response_model=GymBookingOut)
def cancel(booking_id: int, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    b = db.get(GymBooking, booking_id)
    if not b or b.student_id != user.id:
        raise not_found("Booking")
    if b.status != GymBookingStatus.BOOKED:
        raise bad_request("INVALID_STATUS", "This booking cannot be cancelled.")
    if b.slot.start_at - now_utc() < CANCEL_BEFORE:
        raise bad_request("CANCEL_WINDOW_PASSED", "Bookings can be cancelled until 1 hour before the slot.")
    b.status = GymBookingStatus.CANCELLED
    db.commit()
    return _booking_out(b)


@router.patch("/bookings/{booking_id}/attendance", response_model=GymBookingOut)
def attendance(booking_id: int, body: GymAttendanceIn, user: User = Depends(gym_staff), db: Session = Depends(get_db)):
    b = db.get(GymBooking, booking_id)
    if not b:
        raise not_found("Booking")
    if b.status == GymBookingStatus.CANCELLED:
        raise bad_request("INVALID_STATUS", "This booking was cancelled.")
    if body.status == AttendanceStatus.ON_LEAVE:
        raise bad_request("INVALID_STATUS", "Use PRESENT or ABSENT.")
    if b.slot.start_at > now_utc():
        raise bad_request("SLOT_NOT_STARTED", "Attendance can be marked once the slot starts.")
    b.status = GymBookingStatus.ATTENDED if body.status == AttendanceStatus.PRESENT else GymBookingStatus.NO_SHOW
    b.marked_at = now_utc()
    db.flush()
    if b.status == GymBookingStatus.NO_SHOW:
        since = today_ist() - timedelta(days=NO_SHOW_WINDOW_DAYS)
        count = db.scalar(select(func.count(GymBooking.id)).where(
            GymBooking.student_id == b.student_id, GymBooking.status == GymBookingStatus.NO_SHOW,
            GymBooking.date >= since)) or 0
        if count >= NO_SHOW_LIMIT:
            profile = db.get(StudentProfile, b.student_id)
            if profile:
                profile.gym_blocked_until = now_utc() + timedelta(days=BLOCK_DAYS)
                # cancel her upcoming bookings
                for fb in db.scalars(select(GymBooking).join(GymSlot).where(
                        GymBooking.student_id == b.student_id, GymBooking.status == GymBookingStatus.BOOKED,
                        GymSlot.start_at > now_utc())):
                    fb.status = GymBookingStatus.CANCELLED
                notify(db, [b.student_id], "GYM_BLOCKED", "Gym bookings blocked for 7 days",
                       "You missed 3 booked slots in 30 days.", "gym_booking", b.id)
    db.commit()
    return _booking_out(b)
