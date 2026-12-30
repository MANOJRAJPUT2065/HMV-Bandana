from pydantic import BaseModel, Field

from app.models.enums import RequestDecision
from app.schemas.common import DT, ORM, UserBrief


class HostelOut(BaseModel):
    id: int
    name: str
    curfew_time: str
    floors: int
    total_beds: int
    occupied_beds: int


class BedOut(BaseModel):
    id: int
    label: str
    occupied: bool
    allocation_id: int | None = None
    student: UserBrief | None = None


class RoomOut(BaseModel):
    id: int
    hostel_id: int
    floor: int
    number: str
    capacity: int
    occupied: int
    available: int
    beds: list[BedOut]


class AllocationIn(BaseModel):
    student_id: int
    bed_id: int


class TransferIn(BaseModel):
    bed_id: int


class AllocationOut(BaseModel):
    id: int
    student: UserBrief
    bed_id: int
    bed_label: str
    room_id: int
    room_number: str
    floor: int
    hostel_id: int
    active: bool
    start_at: DT
    end_at: DT | None
    end_reason: str | None


class RoomChangeIn(BaseModel):
    reason: str = Field(min_length=5, max_length=1000)
    preferred_room: str | None = Field(None, max_length=40)


class RoomChangeDecision(BaseModel):
    decision: RequestDecision
    note: str | None = None
    bed_id: int | None = Field(None, description="Required when approving: the new bed")


class RoomChangeOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    reason: str
    preferred_room: str | None
    status: str
    decided_at: DT | None
    decision_note: str | None
    new_bed_id: int | None
    created_at: DT
