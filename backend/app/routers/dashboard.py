from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.core.timeutil import ist_at, ist_day_bounds, now_utc, parse_hhmm, to_ist, today_ist, week_start_ist
from app.models import (Allocation, Bed, BookIssue, CafeOrder, Complaint, GymBooking, Hostel, Outpass, Room,
                        SeatBooking, SOSAlert, User)
from app.models.enums import (ComplaintCategory, ComplaintStatus, GymBookingStatus, OutpassStatus, Role,
                              SOSStatus)
from app.schemas.misc import DashboardOut, HostelOccupancy, UsageWeek

router = APIRouter(tags=["Dashboard"])
OPEN_COMPLAINTS = (ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS, ComplaintStatus.REOPENED)


def _count(db: Session, stmt) -> int:
    return db.scalar(stmt) or 0


@router.get("/dashboard/summary", response_model=DashboardOut)
def summary(user: User = Depends(require_roles(Role.CHIEF_WARDEN, Role.WARDEN)), db: Session = Depends(get_db)):
    """Chief warden: all hostels. Warden: her own hostel only."""
    hostels = db.scalars(select(Hostel).order_by(Hostel.id)).all()
    if user.role == Role.WARDEN:
        hostels = [h for h in hostels if h.id == user.hostel_id]
    ids = [h.id for h in hostels]
    now = now_utc()
    day_start, day_end = ist_day_bounds(today_ist())
    rows = []
    for h in hostels:
        total = _count(db, select(func.count(Bed.id)).join(Room).where(Room.hostel_id == h.id))
        occ = _count(db, select(func.count(Allocation.id)).join(Bed).join(Room)
                     .where(Room.hostel_id == h.id, Allocation.active.is_(True)))
        rows.append(HostelOccupancy(
            hostel_id=h.id, hostel_name=h.name, total_beds=total, occupied_beds=occ,
            occupancy_rate=round(occ / total * 100, 1) if total else 0.0,
            students=_count(db, select(func.count(User.id)).where(User.role == Role.STUDENT, User.hostel_id == h.id,
                                                                  User.is_active.is_(True))),
            out_now=_count(db, select(func.count(Outpass.id)).where(
                Outpass.hostel_id == h.id, Outpass.status.in_((OutpassStatus.OUT, OutpassStatus.LATE)))),
            late_today=_count(db, select(func.count(Outpass.id)).where(
                Outpass.hostel_id == h.id, Outpass.late_at >= day_start, Outpass.late_at < day_end)),
            open_complaints=_count(db, select(func.count(Complaint.id)).where(
                Complaint.hostel_id == h.id, Complaint.status.in_(OPEN_COMPLAINTS))),
            open_sos=_count(db, select(func.count(SOSAlert.id)).where(
                SOSAlert.hostel_id == h.id, SOSAlert.status != SOSStatus.RESOLVED)),
        ))
    by_cat = {c: 0 for c in ComplaintCategory}
    for cat, n in db.execute(select(Complaint.category, func.count(Complaint.id)).where(
            Complaint.hostel_id.in_(ids), Complaint.status.in_(OPEN_COMPLAINTS)).group_by(Complaint.category)):
        by_cat[ComplaintCategory(cat)] = n
    since30 = now - timedelta(days=30)
    sos_rows = db.scalars(select(SOSAlert.created_at).where(SOSAlert.hostel_id.in_(ids),
                                                            SOSAlert.created_at >= since30)).all()
    per_day: dict[str, int] = {}
    for ts in sos_rows:
        k = to_ist(ts).date().isoformat()
        per_day[k] = per_day.get(k, 0) + 1
    week_start = ist_at(week_start_ist(), parse_hhmm("00:00"))
    student_ids = select(User.id).where(User.hostel_id.in_(ids), User.role == Role.STUDENT)
    usage = UsageWeek(
        gym_bookings=_count(db, select(func.count(GymBooking.id)).where(
            GymBooking.date >= week_start_ist(), GymBooking.status != GymBookingStatus.CANCELLED,
            GymBooking.student_id.in_(student_ids))),
        gym_attended=_count(db, select(func.count(GymBooking.id)).where(
            GymBooking.date >= week_start_ist(), GymBooking.status == GymBookingStatus.ATTENDED,
            GymBooking.student_id.in_(student_ids))),
        cafe_orders=_count(db, select(func.count(CafeOrder.id)).where(
            CafeOrder.order_date >= week_start_ist(), CafeOrder.student_id.in_(student_ids))),
        library_issues=_count(db, select(func.count(BookIssue.id)).where(
            BookIssue.issued_at >= week_start, BookIssue.student_id.in_(student_ids))),
        seat_bookings=_count(db, select(func.count(SeatBooking.id)).where(
            SeatBooking.date >= week_start_ist(), SeatBooking.cancelled.is_(False),
            SeatBooking.student_id.in_(student_ids))),
    )
    return DashboardOut(
        generated_at=now, hostels=rows,
        students_out_now=sum(r.out_now for r in rows),
        late_returns_today=sum(r.late_today for r in rows),
        pending_outpasses=_count(db, select(func.count(Outpass.id)).where(
            Outpass.hostel_id.in_(ids), Outpass.status == OutpassStatus.PENDING)),
        open_complaints_by_category=by_cat,
        overdue_complaints=_count(db, select(func.count(Complaint.id)).where(
            Complaint.hostel_id.in_(ids), Complaint.status.in_(OPEN_COMPLAINTS),
            Complaint.created_at < now - timedelta(hours=48))),
        sos_last_30_days=len(sos_rows),
        sos_open=sum(r.open_sos for r in rows),
        sos_by_day=[{"date": k, "count": v} for k, v in sorted(per_day.items())],
        usage_this_week=usage,
    )
