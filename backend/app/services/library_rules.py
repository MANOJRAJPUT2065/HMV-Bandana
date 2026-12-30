from datetime import datetime

from app.core.timeutil import now_utc, to_ist

FINE_PER_DAY = 2
LOAN_DAYS = 14
MAX_BOOKS = 3
MAX_RENEWALS = 1


def days_late(due_at: datetime, at: datetime | None = None) -> int:
    """Whole calendar days (Asia/Kolkata) after the due date."""
    at = at or now_utc()
    return max(0, (to_ist(at).date() - to_ist(due_at).date()).days)


def fine_for(due_at: datetime, at: datetime | None = None) -> int:
    return days_late(due_at, at) * FINE_PER_DAY
