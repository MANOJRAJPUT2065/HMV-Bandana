import datetime as dt

from pydantic import BaseModel, Field

from app.models.enums import (AppointmentStatus, AppointmentType, CareRequestKind, CareRequestStatus,
                              ComplaintCategory, FeeStatus)
from app.schemas.common import DT, ORM, InDT, UserBrief


# ---- medical ----
class AppointmentIn(BaseModel):
    type: AppointmentType
    slot: InDT
    reason: str = Field("", max_length=1000)


class AppointmentUpdate(BaseModel):
    status: AppointmentStatus
    note: str | None = None


class AppointmentOut(BaseModel):
    id: int
    kind: str = "APPOINTMENT"
    student: UserBrief
    type: str
    slot: DT
    reason: str | None
    status: str
    staff_note: str | None
    created_at: DT


class CareRequestIn(BaseModel):
    kind: CareRequestKind = CareRequestKind.CARE_KIT
    note: str = Field("", max_length=500)


class CareRequestUpdate(BaseModel):
    status: CareRequestStatus


class CareRequestOut(BaseModel):
    id: int
    kind: str
    label: str
    student: UserBrief
    room_label: str | None
    note: str | None
    status: str
    created_at: DT
    updated_at: DT | None


class MedicalRequestsOut(BaseModel):
    appointments: list[AppointmentOut]
    care_requests: list[CareRequestOut]
    total_appointments: int
    total_care_requests: int
    page: int
    page_size: int


class SlotOut(BaseModel):
    slot: DT
    available: bool


# ---- notices ----
class NoticeIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=3, max_length=5000)
    hostel_id: int | None = Field(None, description="Empty = all hostels (chief warden only)")
    pinned: bool = False
    expires_at: InDT | None = None


class NoticeUpdate(BaseModel):
    title: str | None = Field(None, min_length=3, max_length=200)
    body: str | None = Field(None, min_length=3, max_length=5000)
    pinned: bool | None = None
    expires_at: InDT | None = None


class NoticeOut(ORM):
    id: int
    title: str
    body: str
    hostel_id: int | None
    pinned: bool
    expires_at: DT | None
    created_by: int
    author_name: str
    created_at: DT


# ---- fees ----
class FeeIn(BaseModel):
    student_id: int
    semester: str = Field(min_length=2, max_length=40)
    amount: int = Field(gt=0, le=1_000_000)
    due_date: dt.date
    status: FeeStatus = FeeStatus.PENDING


class FeeUpdate(BaseModel):
    status: FeeStatus | None = None
    amount: int | None = Field(None, gt=0)
    due_date: dt.date | None = None


class FeeOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    semester: str
    amount: int
    due_date: dt.date
    status: str
    overdue: bool = False
    created_at: DT


# ---- notifications ----
class NotificationOut(ORM):
    id: int
    type: str
    title: str
    body: str
    entity: str | None
    entity_id: int | None
    read_at: DT | None
    created_at: DT


class UnreadCount(BaseModel):
    unread: int


# ---- dashboard ----
class HostelOccupancy(BaseModel):
    hostel_id: int
    hostel_name: str
    total_beds: int
    occupied_beds: int
    occupancy_rate: float
    students: int
    out_now: int
    late_today: int
    open_complaints: int
    open_sos: int


class UsageWeek(BaseModel):
    gym_bookings: int
    gym_attended: int
    cafe_orders: int
    library_issues: int
    seat_bookings: int


class DashboardOut(BaseModel):
    generated_at: DT
    hostels: list[HostelOccupancy]
    students_out_now: int
    late_returns_today: int
    pending_outpasses: int
    open_complaints_by_category: dict[ComplaintCategory, int]
    overdue_complaints: int
    sos_last_30_days: int
    sos_open: int
    sos_by_day: list[dict]
    usage_this_week: UsageWeek


# ---- settings ----
class HoursRange(BaseModel):
    start: str = Field(pattern=r"^\d{2}:\d{2}$")
    end: str = Field(pattern=r"^\d{2}:\d{2}$")


class SlotHours(HoursRange):
    slot_minutes: int = Field(ge=10, le=120)


class GymSettings(BaseModel):
    capacity: int = Field(ge=1, le=100)
    trainer_name: str = Field(min_length=2, max_length=120)


class HostelCurfew(BaseModel):
    hostel_id: int
    name: str | None = None
    curfew_time: str = Field(pattern=r"^\d{2}:\d{2}$")


class SettingsOut(BaseModel):
    visiting_hours: HoursRange
    gym: GymSettings
    doctor_hours: SlotHours
    counselling_hours: SlotHours
    hostels: list[HostelCurfew]


class SettingsUpdate(BaseModel):
    visiting_hours: HoursRange | None = None
    gym: GymSettings | None = None
    doctor_hours: SlotHours | None = None
    counselling_hours: SlotHours | None = None
    hostels: list[HostelCurfew] | None = None


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    label: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=3, max_length=30)
    hostel_id: int | None = None
    sort_order: int = 0


class ContactUpdate(BaseModel):
    name: str | None = None
    label: str | None = None
    phone: str | None = None
    hostel_id: int | None = None
    sort_order: int | None = None


class ContactOut(ORM):
    id: int
    name: str
    label: str
    phone: str
    hostel_id: int | None
    sort_order: int
