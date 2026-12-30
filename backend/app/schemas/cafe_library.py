import datetime as dt

from pydantic import BaseModel, Field

from app.models.enums import CafeOrderStatus
from app.schemas.common import DT, ORM, Money, UserBrief


class CafeItemIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    price: float = Field(gt=0, le=10000)
    is_veg: bool = True
    available: bool = True
    description: str = Field("", max_length=300)


class CafeItemUpdate(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=120)
    category: str | None = None
    price: float | None = Field(None, gt=0, le=10000)
    is_veg: bool | None = None
    available: bool | None = None
    description: str | None = None


class CafeItemOut(ORM):
    id: int
    name: str
    category: str
    price: Money
    is_veg: bool
    available: bool
    description: str


class OrderLineIn(BaseModel):
    item_id: int
    qty: int = Field(ge=1, le=10)


class OrderIn(BaseModel):
    items: list[OrderLineIn] = Field(min_length=1, max_length=20)


class OrderStatusIn(BaseModel):
    status: CafeOrderStatus


class OrderLineOut(ORM):
    item_id: int
    name: str
    qty: int
    unit_price: Money


class OrderOut(ORM):
    id: int
    student: UserBrief
    token_number: int
    order_date: dt.date
    status: str
    total: Money
    items: list[OrderLineOut]
    created_at: DT
    updated_at: DT | None


# ---- library ----
class BookIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    author: str = Field(min_length=1, max_length=160)
    isbn: str = Field(min_length=10, max_length=20)
    subject: str = Field(min_length=1, max_length=80)
    total_copies: int = Field(1, ge=1, le=100)


class BookUpdate(BaseModel):
    title: str | None = None
    author: str | None = None
    subject: str | None = None
    total_copies: int | None = Field(None, ge=1, le=100)


class BookOut(ORM):
    id: int
    title: str
    author: str
    isbn: str
    subject: str
    total_copies: int
    available_copies: int
    waiting: int = 0


class IssueIn(BaseModel):
    book_id: int
    student_id: int


class IssueOut(BaseModel):
    id: int
    book: BookOut
    student: UserBrief
    issued_at: DT
    due_at: DT
    returned_at: DT | None
    renewals: int
    fine: int
    overdue: bool
    days_late: int


class ReservationIn(BaseModel):
    book_id: int


class ReservationOut(BaseModel):
    id: int
    book: BookOut
    student: UserBrief
    status: str
    position: int | None
    notified_at: DT | None
    created_at: DT


class SeatSlot(BaseModel):
    start_at: DT
    end_at: DT
    slot_start: str
    booked: bool
    mine: bool


class SeatOut(BaseModel):
    id: int
    label: str
    slots: list[SeatSlot]


class SeatBookingIn(BaseModel):
    seat_id: int
    date: dt.date
    slot_start: str = Field(pattern=r"^\d{2}:\d{2}$", description="e.g. 06:00, 08:00 ... 22:00")


class SeatBookingOut(BaseModel):
    id: int
    seat_id: int
    seat_label: str
    student_id: int
    date: dt.date
    start_at: DT
    end_at: DT
    cancelled: bool
