from datetime import date as Date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import ensure_hostel_access, require_roles
from app.core.errors import bad_request
from app.core.timeutil import today_ist
from app.models import Allocation, Attendance, Bed, Hostel, Room, User
from app.models.enums import AttendanceStatus, Role
from app.schemas.common import UserBrief
from app.schemas.safety import AttendanceIn, AttendanceRow, AttendanceSaveOut
from app.services.notify import chiefs, notify, wardens_of
from app.services.outpass_rules import night_window, students_on_leave

router = APIRouter(tags=["Roll call"])
managers = require_roles(Role.WARDEN, Role.CHIEF_WARDEN)


def _resolve_hostel(user: User, hostel_id: int | None) -> int:
    hid = hostel_id or user.hostel_id
    if not hid:
        raise bad_request("HOSTEL_REQUIRED", "Choose a hostel.", {"hostel_id": "Required"})
    ensure_hostel_access(user, hid)
    return hid


def _rows(db: Session, hostel_id: int, d: Date, floor: int | None = None) -> list[AttendanceRow]:
    hostel = db.get(Hostel, hostel_id)
    students = db.scalars(select(User).where(User.role == Role.STUDENT, User.hostel_id == hostel_id,
                                             User.is_active.is_(True)).order_by(User.roll_no)).all()
    rooms = {a.student_id: a.bed.room for a in db.scalars(
        select(Allocation).join(Bed).join(Room).where(Room.hostel_id == hostel_id, Allocation.active.is_(True)))}
    marks = {a.student_id: a for a in db.scalars(select(Attendance).where(Attendance.hostel_id == hostel_id,
                                                                         Attendance.date == d))}
    away = students_on_leave(db, *night_window(hostel, d), [s.id for s in students])
    rows = []
    for s in students:
        room = rooms.get(s.id)
        if floor is not None and (room is None or room.floor != floor):
            continue
        m = marks.get(s.id)
        status = m.status if m else (AttendanceStatus.ON_LEAVE if s.id in away else None)
        rows.append(AttendanceRow(student=UserBrief.model_validate(s), floor=room.floor if room else None,
                                  room_number=room.number if room else None, status=status, marked=m is not None,
                                  has_active_outpass=s.id in away))
    return rows


@router.get("/attendance", response_model=list[AttendanceRow])
def get_roll_call(hostel_id: int | None = None, date: Date | None = None, floor: int | None = None,
                  user: User = Depends(managers), db: Session = Depends(get_db)):
    hid = _resolve_hostel(user, hostel_id)
    return _rows(db, hid, date or today_ist(), floor)


@router.post("/attendance", response_model=AttendanceSaveOut)
def save_roll_call(body: AttendanceIn, user: User = Depends(managers), db: Session = Depends(get_db)):
    hid = _resolve_hostel(user, body.hostel_id)
    if body.date > today_ist():
        raise bad_request("FUTURE_DATE", "Roll call cannot be marked for a future date.")
    hostel = db.get(Hostel, hid)
    ids = [e.student_id for e in body.entries]
    students = {s.id: s for s in db.scalars(select(User).where(User.id.in_(ids)))}
    for sid in ids:
        s = students.get(sid)
        if not s or s.role != Role.STUDENT or s.hostel_id != hid:
            raise bad_request("STUDENT_NOT_IN_HOSTEL", f"Student {sid} is not in this hostel.")
    away = students_on_leave(db, *night_window(hostel, body.date), ids)
    existing = {a.student_id: a for a in db.scalars(select(Attendance).where(Attendance.date == body.date,
                                                                            Attendance.student_id.in_(ids)))}
    absent: list[User] = []
    on_leave = 0
    for e in body.entries:
        status = AttendanceStatus.ON_LEAVE if e.student_id in away else e.status
        if status == AttendanceStatus.ON_LEAVE:
            on_leave += 1
            if e.student_id not in away:  # ON_LEAVE without an outpass is not allowed
                status = AttendanceStatus.ABSENT
                on_leave -= 1
        row = existing.get(e.student_id)
        was_absent = row is not None and row.status == AttendanceStatus.ABSENT
        if row:
            row.status, row.marked_by = status, user.id
        else:
            db.add(Attendance(hostel_id=hid, student_id=e.student_id, date=body.date, status=status,
                              marked_by=user.id))
        if status == AttendanceStatus.ABSENT and not was_absent:
            absent.append(students[e.student_id])
    if absent:
        names = ", ".join(s.full_name for s in absent)
        notify(db, wardens_of(db, hid) + chiefs(db), "ROLL_CALL_ABSENT",
               f"{len(absent)} absent at roll call in {hostel.name}", f"Absent without outpass: {names}",
               "attendance", None)
    db.commit()
    return AttendanceSaveOut(date=body.date, saved=len(body.entries), on_leave=on_leave, absent_alerts=len(absent),
                             rows=[r for r in _rows(db, hid, body.date) if r.student.id in ids])
