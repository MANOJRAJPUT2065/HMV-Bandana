"""Time helpers. Store UTC; compute local rules (curfew, slots) in Asia/Kolkata."""
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

IST = ZoneInfo(settings.timezone)
UTC = timezone.utc


def now_utc() -> datetime:
    return datetime.now(UTC)


def ensure_aware(dt: datetime) -> datetime:
    """Naive datetimes coming from clients are treated as Asia/Kolkata local time."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST)
    return dt


def to_ist(dt: datetime) -> datetime:
    return ensure_aware(dt).astimezone(IST)


def today_ist() -> date:
    return now_utc().astimezone(IST).date()


def ist_at(d: date, t: time) -> datetime:
    """Local date + local time -> aware UTC datetime."""
    return datetime.combine(d, t, tzinfo=IST).astimezone(UTC)


def parse_hhmm(value: str) -> time:
    h, m = value.split(":")
    return time(int(h), int(m))


def ist_day_bounds(d: date) -> tuple[datetime, datetime]:
    start = ist_at(d, time(0, 0))
    return start, start + timedelta(days=1)


def week_start_ist(d: date | None = None) -> date:
    d = d or today_ist()
    return d - timedelta(days=d.weekday())
