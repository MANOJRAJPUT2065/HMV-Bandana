from pydantic import BaseModel, Field

from app.models.enums import ComplaintPriority, ComplaintStatus
from app.schemas.common import DT, ORM, UserBrief


class ComplaintUpdate(BaseModel):
    status: ComplaintStatus | None = None
    assigned_to: int | None = None
    priority: ComplaintPriority | None = None
    note: str | None = Field(None, max_length=1000)


class ComplaintOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    category: str
    priority: str
    description: str
    has_photo: bool
    photo_url: str | None
    status: str
    assigned_to: int | None
    assignee: UserBrief | None
    note: str | None
    is_overdue: bool
    resolved_at: DT | None
    updated_at: DT | None
    created_at: DT
