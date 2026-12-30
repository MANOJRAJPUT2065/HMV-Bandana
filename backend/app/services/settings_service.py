from typing import Any

from sqlalchemy.orm import Session

from app.models import Setting

DEFAULTS: dict[str, Any] = {
    "visiting_hours": {"start": "10:00", "end": "18:00"},
    "gym": {"capacity": 15, "trainer_name": "Ms. Kavya Sharma"},
    "doctor_hours": {"start": "10:00", "end": "13:00", "slot_minutes": 20},
    "counselling_hours": {"start": "11:00", "end": "16:00", "slot_minutes": 60},
}


def get_setting(db: Session, key: str) -> Any:
    row = db.get(Setting, key)
    if row is None:
        return DEFAULTS[key]
    return row.value


def set_setting(db: Session, key: str, value: Any) -> None:
    row = db.get(Setting, key)
    if row is None:
        db.add(Setting(key=key, value=value))
    else:
        row.value = value
