from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Allocation, Bed, Room


def active_allocation(db: Session, student_id: int) -> Allocation | None:
    return db.scalar(select(Allocation).where(Allocation.student_id == student_id, Allocation.active.is_(True)))


def room_label(db: Session, student_id: int) -> str | None:
    alloc = active_allocation(db, student_id)
    if not alloc:
        return None
    bed: Bed = alloc.bed
    room: Room = bed.room
    return f"Room {room.number}, bed {bed.label}"
