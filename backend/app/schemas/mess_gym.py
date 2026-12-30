import datetime as dt

from pydantic import BaseModel, Field

from app.models.enums import AttendanceStatus, DietType, Meal, RequestDecision
from app.schemas.common import DT, ORM, UserBrief


class MenuDay(BaseModel):
    day_of_week: int = Field(ge=0, le=6, description="0 = Monday")
    date: dt.date | None = None
    breakfast: str = ""
    lunch: str = ""
    snacks: str = ""
    dinner: str = ""


class MenuOut(BaseModel):
    hostel_id: int
    week_start: dt.date
    is_template: bool = Field(description="True when copied from an earlier week because none was set")
    days: list[MenuDay]


class MenuIn(BaseModel):
    hostel_id: int
    week_start: dt.date
    days: list[MenuDay] = Field(min_length=1, max_length=7)


class FeedbackIn(BaseModel):
    date: dt.date
    meal: Meal
    rating: int = Field(ge=1, le=5)
    comment: str = Field("", max_length=1000)


class FeedbackOut(ORM):
    id: int
    student_id: int
    hostel_id: int
    date: dt.date
    meal: str
    rating: int
    comment: str
    created_at: DT


class DietIn(BaseModel):
    diet_type: DietType
    details: str = Field("", max_length=1000)


class DietDecision(BaseModel):
    decision: RequestDecision
    note: str | None = None


class DietOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    diet_type: str
    details: str
    status: str
    decision_note: str | None
    created_at: DT


class MealCount(BaseModel):
    meal: Meal
    residents: int
    off: int
    expected: int
    off_students: list[UserBrief]


class HeadcountOut(BaseModel):
    hostel_id: int
    date: dt.date
    meals: list[MealCount]


class GymSlotOut(BaseModel):
    id: int
    date: dt.date
    start_at: DT
    end_at: DT
    capacity: int
    booked: int
    available: int
    trainer_name: str
    my_booking_id: int | None = None


class GymBookingIn(BaseModel):
    slot_id: int


class GymAttendanceIn(BaseModel):
    status: AttendanceStatus = Field(description="PRESENT = attended, ABSENT = no-show")


class GymBookingOut(ORM):
    id: int
    slot_id: int
    student: UserBrief
    date: dt.date
    status: str
    start_at: DT
    end_at: DT
    created_at: DT
