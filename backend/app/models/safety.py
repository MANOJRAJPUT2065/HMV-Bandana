"""Outpasses, gate, roll call, visitors, SOS, confidential reports."""
from datetime import date, datetime

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedMixin, IdMixin
from app.models.core import Guardian, User
from app.models.types import UTCDateTime


class Outpass(IdMixin, CreatedMixin, Base):
    __tablename__ = "outpasses"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    type: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(15), default="PENDING", index=True)
    start_at: Mapped[datetime] = mapped_column(UTCDateTime)
    end_at: Mapped[datetime] = mapped_column(UTCDateTime)
    destination: Mapped[str] = mapped_column(String(200))
    reason: Mapped[str] = mapped_column(Text, default="")
    guardian_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    guardian_confirmed_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    guardian_confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    out_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    in_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    eta: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    on_my_way_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    reminder_sent: Mapped[bool] = mapped_column(Boolean, default=False)
    late_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])


class UsedQrToken(IdMixin, CreatedMixin, Base):
    __tablename__ = "used_qr_tokens"
    jti: Mapped[str] = mapped_column(String(64), unique=True)
    outpass_id: Mapped[int] = mapped_column(ForeignKey("outpasses.id"))


class GateLog(IdMixin, CreatedMixin, Base):
    __tablename__ = "gate_logs"
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    guard_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(String(10), default="OUTPASS")
    direction: Mapped[str] = mapped_column(String(5))
    result: Mapped[str] = mapped_column(String(10))
    reason: Mapped[str] = mapped_column(String(200), default="")
    outpass_id: Mapped[int | None] = mapped_column(ForeignKey("outpasses.id"), nullable=True)
    visit_id: Mapped[int | None] = mapped_column(ForeignKey("visits.id"), nullable=True)
    student_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    student: Mapped[User | None] = relationship(foreign_keys=[student_id])
    guard: Mapped[User] = relationship(foreign_keys=[guard_id])


class Attendance(IdMixin, CreatedMixin, Base):
    __tablename__ = "attendance"
    __table_args__ = (UniqueConstraint("student_id", "date", name="uq_attendance_student_date"),)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    date: Mapped[date] = mapped_column(Date, index=True)
    status: Mapped[str] = mapped_column(String(10))
    marked_by: Mapped[int] = mapped_column(ForeignKey("users.id"))

    student: Mapped[User] = relationship(foreign_keys=[student_id])


class Visit(IdMixin, CreatedMixin, Base):
    __tablename__ = "visits"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    guardian_id: Mapped[int] = mapped_column(ForeignKey("guardians.id"))
    scheduled_at: Mapped[datetime] = mapped_column(UTCDateTime)
    purpose: Mapped[str] = mapped_column(String(200), default="")
    location: Mapped[str] = mapped_column(String(40), default="Visitor lounge")
    status: Mapped[str] = mapped_column(String(15), default="REQUESTED", index=True)
    visit_code: Mapped[str | None] = mapped_column(String(6), nullable=True, index=True)
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    note: Mapped[str | None] = mapped_column(Text, nullable=True)
    checked_in_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    checked_out_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    checked_in_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])
    guardian: Mapped[Guardian] = relationship()


class SOSAlert(IdMixin, CreatedMixin, Base):
    __tablename__ = "sos_alerts"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    room_label: Mapped[str | None] = mapped_column(String(40), nullable=True)
    note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(15), default="OPEN", index=True)
    acknowledged_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    acknowledged_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    acknowledge_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    resolved_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    resolve_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    escalated: Mapped[bool] = mapped_column(Boolean, default=False)
    escalated_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])


class ConfidentialReport(IdMixin, CreatedMixin, Base):
    __tablename__ = "confidential_reports"
    student_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    hostel_id: Mapped[int | None] = mapped_column(ForeignKey("hostels.id"), nullable=True)
    anonymous: Mapped[bool] = mapped_column(Boolean, default=False)
    category: Mapped[str] = mapped_column(String(20))
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(15), default="OPEN")
    chief_note: Mapped[str | None] = mapped_column(Text, nullable=True)

    student: Mapped[User | None] = relationship(foreign_keys=[student_id])
