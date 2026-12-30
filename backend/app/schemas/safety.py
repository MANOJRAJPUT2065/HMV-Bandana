import datetime as dt

from pydantic import BaseModel, Field

from app.models.enums import AttendanceStatus, ReportCategory, ReportStatus, SOSStatus, VisitStatus
from app.schemas.common import DT, ORM, InDT, UserBrief


# ---- roll call ----
class AttendanceEntryIn(BaseModel):
    student_id: int
    status: AttendanceStatus


class AttendanceIn(BaseModel):
    date: dt.date
    hostel_id: int | None = None
    entries: list[AttendanceEntryIn] = Field(min_length=1)


class AttendanceRow(BaseModel):
    student: UserBrief
    floor: int | None
    room_number: str | None
    status: AttendanceStatus | None
    marked: bool
    has_active_outpass: bool


class AttendanceSaveOut(BaseModel):
    date: dt.date
    saved: int
    on_leave: int
    absent_alerts: int
    rows: list[AttendanceRow]


# ---- visitors ----
class VisitIn(BaseModel):
    guardian_id: int
    scheduled_at: InDT
    purpose: str = Field("", max_length=200)


class VisitUpdate(BaseModel):
    status: VisitStatus = Field(description="APPROVED or REFUSED")
    note: str | None = Field(None, max_length=500)


class CheckInIn(BaseModel):
    visit_code: str = Field(pattern=r"^\d{6}$")


class GuardianBrief(ORM):
    id: int
    name: str
    relation: str


class VisitOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    guardian: GuardianBrief
    scheduled_at: DT
    purpose: str
    location: str
    status: str
    visit_code: str | None = None
    decided_at: DT | None
    note: str | None
    checked_in_at: DT | None
    checked_out_at: DT | None
    created_at: DT


# ---- SOS ----
class SOSIn(BaseModel):
    note: str = Field("", max_length=500)


class SOSUpdate(BaseModel):
    status: SOSStatus
    note: str | None = Field(None, max_length=500)


class SOSOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    room_label: str | None
    note: str
    status: str
    acknowledged_by: int | None
    acknowledged_at: DT | None
    acknowledge_note: str | None
    resolved_by: int | None
    resolved_at: DT | None
    resolve_note: str | None
    escalated: bool
    escalated_at: DT | None
    created_at: DT


# ---- confidential reports ----
class ReportIn(BaseModel):
    category: ReportCategory
    description: str = Field(min_length=10, max_length=5000)
    anonymous: bool = False


class ReportUpdate(BaseModel):
    status: ReportStatus
    note: str | None = None


class ReportReceipt(BaseModel):
    id: int
    category: str
    anonymous: bool
    status: str
    created_at: DT


class ReportOut(ORM):
    id: int
    category: str
    description: str
    anonymous: bool
    student: UserBrief | None
    hostel_id: int | None
    status: str
    chief_note: str | None
    created_at: DT
