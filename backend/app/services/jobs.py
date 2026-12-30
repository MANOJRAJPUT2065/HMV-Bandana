"""Background jobs. Each takes a Session so tests can call them directly."""
import logging
from datetime import timedelta

from apscheduler.schedulers.background import BackgroundScheduler
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.timeutil import now_utc, to_ist
from app.core.ws import hub
from app.models import BookIssue, Complaint, Hostel, Outpass, SOSAlert
from app.models.enums import ComplaintStatus, OutpassStatus, Role, SOSStatus
from app.schemas.outpass import OutpassOut
from app.services.audit import audit
from app.services.library_rules import fine_for
from app.services.notify import chiefs, notify, wardens_of
from app.services.outpass_rules import curfew_at

log = logging.getLogger("hmv.jobs")
SOS_ESCALATE_AFTER = timedelta(minutes=2)
REMINDER_BEFORE = timedelta(minutes=30)


def escalate_sos(db: Session) -> int:
    cutoff = now_utc() - SOS_ESCALATE_AFTER
    alerts = db.scalars(select(SOSAlert).where(SOSAlert.status == SOSStatus.OPEN, SOSAlert.escalated.is_(False),
                                               SOSAlert.created_at <= cutoff)).all()
    for a in alerts:
        a.escalated, a.escalated_at = True, now_utc()
        audit(db, None, "SOS_ESCALATED", "sos", a.id)
        notify(db, chiefs(db), "SOS_ESCALATED", f"SOS not acknowledged in 2 min: {a.student.full_name}",
               a.room_label or "", "sos", a.id)
    db.commit()
    from app.routers.sos import sos_event
    for a in alerts:
        hub.publish("SOS_UPDATED", sos_event(a), a.hostel_id)
    return len(alerts)


def mark_late(db: Session) -> int:
    ops = db.scalars(select(Outpass).where(Outpass.status == OutpassStatus.OUT, Outpass.end_at < now_utc())).all()
    for op in ops:
        op.status, op.late_at = OutpassStatus.LATE, now_utc()
        notify(db, wardens_of(db, op.hostel_id) + chiefs(db), "OUTPASS_LATE",
               f"Late return: {op.student.full_name}", f"Was due back {to_ist(op.end_at).strftime('%d %b %H:%M')}",
               "outpass", op.id)
        notify(db, [op.student_id], "OUTPASS_LATE", "You are late", "Please return safely and tell your warden.",
               "outpass", op.id)
    db.commit()
    for op in ops:
        hub.publish("OUTPASS_LATE", OutpassOut.model_validate(op).model_dump(mode="json"), op.hostel_id,
                    roles=(Role.WARDEN, Role.GUARD))
    return len(ops)


def safe_return_reminders(db: Session) -> int:
    now = now_utc()
    count = 0
    hostels = {h.id: h for h in db.scalars(select(Hostel))}
    for op in db.scalars(select(Outpass).where(Outpass.status == OutpassStatus.OUT, Outpass.reminder_sent.is_(False))):
        curfew_today = curfew_at(hostels[op.hostel_id], to_ist(now).date())
        due = min(op.end_at, curfew_today) if op.end_at.date() == curfew_today.date() or op.end_at < curfew_today \
            else op.end_at
        if now >= due - REMINDER_BEFORE:
            op.reminder_sent = True
            notify(db, [op.student_id], "SAFE_RETURN_REMINDER", "Curfew in 30 minutes",
                   "Tap \"I'm on my way\" with your ETA so your warden knows.", "outpass", op.id)
            count += 1
    db.commit()
    return count


def overdue_complaints(db: Session) -> int:
    cutoff = now_utc() - timedelta(hours=48)
    rows = db.scalars(select(Complaint).where(
        Complaint.status.in_((ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS, ComplaintStatus.REOPENED)),
        Complaint.created_at < cutoff, Complaint.overdue_notified.is_(False))).all()
    for c in rows:
        c.overdue_notified = True
        notify(db, wardens_of(db, c.hostel_id), "COMPLAINT_OVERDUE", f"Overdue complaint #{c.id}",
               f"{c.category} open for over 48 hours", "complaint", c.id)
    db.commit()
    return len(rows)


def library_fines(db: Session) -> int:
    rows = db.scalars(select(BookIssue).where(BookIssue.returned_at.is_(None), BookIssue.due_at < now_utc())).all()
    changed = 0
    for i in rows:
        fine = fine_for(i.due_at)
        if fine != i.fine:
            first = i.fine == 0
            i.fine = fine
            changed += 1
            if first:
                notify(db, [i.student_id], "LIBRARY_OVERDUE", f"Overdue: {i.book.title}",
                       "Fine is ₹2 per day. Please return it soon.", "book_issue", i.id)
    db.commit()
    return changed


def _run(job) -> None:
    db = SessionLocal()
    try:
        job(db)
    except Exception:  # noqa: BLE001
        log.exception("Job %s failed", job.__name__)
        db.rollback()
    finally:
        db.close()


def start_scheduler() -> BackgroundScheduler:
    s = BackgroundScheduler(timezone="UTC")
    s.add_job(_run, "interval", seconds=20, args=[escalate_sos], id="sos", max_instances=1, coalesce=True)
    s.add_job(_run, "interval", seconds=60, args=[mark_late], id="late", max_instances=1, coalesce=True)
    s.add_job(_run, "interval", seconds=60, args=[safe_return_reminders], id="remind", max_instances=1, coalesce=True)
    s.add_job(_run, "interval", minutes=10, args=[overdue_complaints], id="overdue", max_instances=1, coalesce=True)
    s.add_job(_run, "interval", hours=1, args=[library_fines], id="fines", max_instances=1, coalesce=True)
    s.start()
    return s
