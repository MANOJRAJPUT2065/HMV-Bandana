from datetime import date, datetime, time, timedelta

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.errors import AppError, bad_request, conflict
from app.core.timeutil import ist_at, now_utc, parse_hhmm, to_ist
from app.models import Hostel, Outpass
from app.models.enums import OutpassStatus, OutpassType

# statuses that block a new overlapping outpass
BLOCKING = (OutpassStatus.PENDING, OutpassStatus.APPROVED, OutpassStatus.OUT, OutpassStatus.LATE)
GATE_EARLY_MINUTES = 15  # guard may let her out this long before the start time


def curfew_at(hostel: Hostel, d: date) -> datetime:
    return ist_at(d, parse_hhmm(hostel.curfew_time))


def validate_new_outpass(db: Session, student_id: int, hostel: Hostel, type_: str,
                         start: datetime, end: datetime, exclude_id: int | None = None) -> None:
    if end <= start:
        raise AppError(422, "INVALID_TIME_RANGE", "End time must be after the start time.",
                       {"end_at": "Must be after start"})
    if start < now_utc() - timedelta(minutes=5):
        raise AppError(422, "START_IN_PAST", "Start time cannot be in the past.", {"start_at": "In the past"})
    if type_ == OutpassType.LOCAL:
        s_local, e_local = to_ist(start), to_ist(end)
        if s_local.date() != e_local.date():
            raise bad_request("LOCAL_SAME_DAY", "A local outpass must start and end on the same day.")
        curfew = curfew_at(hostel, s_local.date())
        if end > curfew:
            raise bad_request("OUTPASS_AFTER_CURFEW",
                              f"A local outpass must end before curfew ({hostel.curfew_time}).")
    stmt = select(Outpass.id).where(
        Outpass.student_id == student_id,
        Outpass.status.in_(BLOCKING),
        Outpass.start_at < end,
        Outpass.end_at > start,
    )
    if exclude_id:
        stmt = stmt.where(Outpass.id != exclude_id)
    if db.scalar(stmt):
        raise conflict("OUTPASS_OVERLAP", "You already have an active outpass for these dates.")


def night_window(hostel: Hostel, d: date) -> tuple[datetime, datetime]:
    """Roll-call night: from curfew until 06:00 the next morning (Asia/Kolkata)."""
    return curfew_at(hostel, d), ist_at(d + timedelta(days=1), time(6))


def students_on_leave(db: Session, start: datetime, end: datetime | None = None,
                      student_ids: list[int] | None = None) -> set[int]:
    """Students away during [start, end]: OUT/LATE and left before `end`, or APPROVED with an overlapping window."""
    end = end or start
    stmt = select(Outpass.student_id).where(
        or_(
            and_(Outpass.status.in_((OutpassStatus.OUT, OutpassStatus.LATE)), Outpass.start_at <= end),
            and_(Outpass.status == OutpassStatus.APPROVED, Outpass.start_at <= end, Outpass.end_at >= start),
        )
    )
    if student_ids is not None:
        stmt = stmt.where(Outpass.student_id.in_(student_ids))
    return set(db.scalars(stmt))
