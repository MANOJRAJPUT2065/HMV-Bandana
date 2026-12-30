"""Complaints, mess, gym, cafe, library, medical."""
from datetime import date, datetime

from sqlalchemy import Boolean, Date, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedMixin, IdMixin
from app.models.core import User
from app.models.types import UTCDateTime


class Complaint(IdMixin, CreatedMixin, Base):
    __tablename__ = "complaints"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    category: Mapped[str] = mapped_column(String(20))
    priority: Mapped[str] = mapped_column(String(10))
    description: Mapped[str] = mapped_column(Text)
    photo_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(15), default="OPEN", index=True)
    assigned_to: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    overdue_notified: Mapped[bool] = mapped_column(Boolean, default=False)

    student: Mapped[User] = relationship(foreign_keys=[student_id])
    assignee: Mapped[User | None] = relationship(foreign_keys=[assigned_to])


class MessMenu(IdMixin, Base):
    __tablename__ = "mess_menus"
    __table_args__ = (UniqueConstraint("hostel_id", "week_start", "day_of_week", name="uq_mess_menu_day"),)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    week_start: Mapped[date] = mapped_column(Date)
    day_of_week: Mapped[int] = mapped_column(Integer)  # 0 = Monday
    breakfast: Mapped[str] = mapped_column(String(300), default="")
    lunch: Mapped[str] = mapped_column(String(300), default="")
    snacks: Mapped[str] = mapped_column(String(300), default="")
    dinner: Mapped[str] = mapped_column(String(300), default="")


class MessFeedback(IdMixin, CreatedMixin, Base):
    __tablename__ = "mess_feedback"
    __table_args__ = (UniqueConstraint("student_id", "date", "meal", name="uq_mess_feedback"),)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    date: Mapped[date] = mapped_column(Date)
    meal: Mapped[str] = mapped_column(String(10))
    rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str] = mapped_column(Text, default="")


class DietRequest(IdMixin, CreatedMixin, Base):
    __tablename__ = "diet_requests"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    diet_type: Mapped[str] = mapped_column(String(20))
    details: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(10), default="PENDING")
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])


class GymSlot(IdMixin, Base):
    __tablename__ = "gym_slots"
    __table_args__ = (UniqueConstraint("start_at", name="uq_gym_slot_start"),)
    date: Mapped[date] = mapped_column(Date, index=True)
    start_at: Mapped[datetime] = mapped_column(UTCDateTime)
    end_at: Mapped[datetime] = mapped_column(UTCDateTime)
    capacity: Mapped[int] = mapped_column(Integer, default=15)
    trainer_name: Mapped[str] = mapped_column(String(120), default="")


class GymBooking(IdMixin, CreatedMixin, Base):
    __tablename__ = "gym_bookings"
    slot_id: Mapped[int] = mapped_column(ForeignKey("gym_slots.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(10), default="BOOKED")
    marked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    slot: Mapped[GymSlot] = relationship()
    student: Mapped[User] = relationship()


class CafeItem(IdMixin, Base):
    __tablename__ = "cafe_items"
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(60))
    price: Mapped[float] = mapped_column(Numeric(8, 2))
    is_veg: Mapped[bool] = mapped_column(Boolean, default=True)
    available: Mapped[bool] = mapped_column(Boolean, default=True)
    description: Mapped[str] = mapped_column(String(300), default="")


class CafeOrder(IdMixin, CreatedMixin, Base):
    __tablename__ = "cafe_orders"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_number: Mapped[int] = mapped_column(Integer)
    order_date: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(12), default="PLACED", index=True)
    total: Mapped[float] = mapped_column(Numeric(10, 2))
    updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    student: Mapped[User] = relationship()
    items: Mapped[list["CafeOrderItem"]] = relationship(cascade="all, delete-orphan")


class CafeOrderItem(IdMixin, Base):
    __tablename__ = "cafe_order_items"
    order_id: Mapped[int] = mapped_column(ForeignKey("cafe_orders.id"), index=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("cafe_items.id"))
    name: Mapped[str] = mapped_column(String(120))
    qty: Mapped[int] = mapped_column(Integer)
    unit_price: Mapped[float] = mapped_column(Numeric(8, 2))


class Book(IdMixin, Base):
    __tablename__ = "books"
    title: Mapped[str] = mapped_column(String(200), index=True)
    author: Mapped[str] = mapped_column(String(160))
    isbn: Mapped[str] = mapped_column(String(20), unique=True)
    subject: Mapped[str] = mapped_column(String(80))
    total_copies: Mapped[int] = mapped_column(Integer, default=1)
    available_copies: Mapped[int] = mapped_column(Integer, default=1)


class BookIssue(IdMixin, Base):
    __tablename__ = "book_issues"
    book_id: Mapped[int] = mapped_column(ForeignKey("books.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    issued_at: Mapped[datetime] = mapped_column(UTCDateTime)
    due_at: Mapped[datetime] = mapped_column(UTCDateTime)
    returned_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    renewals: Mapped[int] = mapped_column(Integer, default=0)
    fine: Mapped[int] = mapped_column(Integer, default=0)
    issued_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    book: Mapped[Book] = relationship()
    student: Mapped[User] = relationship(foreign_keys=[student_id])


class BookReservation(IdMixin, CreatedMixin, Base):
    __tablename__ = "book_reservations"
    book_id: Mapped[int] = mapped_column(ForeignKey("books.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="WAITING")
    notified_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    book: Mapped[Book] = relationship()
    student: Mapped[User] = relationship()


class ReadingSeat(IdMixin, Base):
    __tablename__ = "reading_seats"
    label: Mapped[str] = mapped_column(String(10), unique=True)


class SeatBooking(IdMixin, CreatedMixin, Base):
    __tablename__ = "seat_bookings"
    __table_args__ = (UniqueConstraint("seat_id", "start_at", name="uq_seat_booking_slot"),)
    seat_id: Mapped[int] = mapped_column(ForeignKey("reading_seats.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    start_at: Mapped[datetime] = mapped_column(UTCDateTime)
    end_at: Mapped[datetime] = mapped_column(UTCDateTime)
    cancelled: Mapped[bool] = mapped_column(Boolean, default=False)

    seat: Mapped[ReadingSeat] = relationship()


class Appointment(IdMixin, CreatedMixin, Base):
    __tablename__ = "appointments"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(12))
    slot_at: Mapped[datetime] = mapped_column(UTCDateTime, index=True)
    reason: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(10), default="BOOKED")
    staff_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    student: Mapped[User] = relationship()


class CareRequest(IdMixin, CreatedMixin, Base):
    __tablename__ = "care_requests"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"))
    kind: Mapped[str] = mapped_column(String(10))
    note: Mapped[str] = mapped_column(Text, default="")
    room_label: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="PENDING")
    handled_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    updated_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])
