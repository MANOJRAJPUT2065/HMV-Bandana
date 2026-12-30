"""Users, hostels, rooms, allocations, notifications, audit, settings."""
from datetime import date, datetime
from typing import Any

from sqlalchemy import JSON, Boolean, Date, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, CreatedMixin, IdMixin
from app.models.types import UTCDateTime


class Hostel(IdMixin, Base):
    __tablename__ = "hostels"
    name: Mapped[str] = mapped_column(String(20), unique=True)
    curfew_time: Mapped[str] = mapped_column(String(5), default="20:00")
    floors: Mapped[int] = mapped_column(Integer, default=3)

    rooms: Mapped[list["Room"]] = relationship(back_populates="hostel", order_by="Room.number")


class Room(IdMixin, Base):
    __tablename__ = "rooms"
    __table_args__ = (UniqueConstraint("hostel_id", "number", name="uq_room_number"),)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    floor: Mapped[int] = mapped_column(Integer)
    number: Mapped[str] = mapped_column(String(10))
    capacity: Mapped[int] = mapped_column(Integer)

    hostel: Mapped[Hostel] = relationship(back_populates="rooms")
    beds: Mapped[list["Bed"]] = relationship(back_populates="room", order_by="Bed.label")


class Bed(IdMixin, Base):
    __tablename__ = "beds"
    __table_args__ = (UniqueConstraint("room_id", "label", name="uq_bed_label"),)
    room_id: Mapped[int] = mapped_column(ForeignKey("rooms.id"), index=True)
    label: Mapped[str] = mapped_column(String(5))

    room: Mapped[Room] = relationship(back_populates="beds")


class User(IdMixin, CreatedMixin, Base):
    __tablename__ = "users"
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    roll_no: Mapped[str | None] = mapped_column(String(30), unique=True, nullable=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(20), index=True)
    hostel_id: Mapped[int | None] = mapped_column(ForeignKey("hostels.id"), nullable=True, index=True)
    facility: Mapped[str | None] = mapped_column(String(20), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=True)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    hostel: Mapped[Hostel | None] = relationship()
    profile: Mapped["StudentProfile | None"] = relationship(back_populates="user", uselist=False)

    @property
    def hostel_name(self) -> str | None:
        return self.hostel.name if self.hostel else None


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    course: Mapped[str] = mapped_column(String(80), default="")
    year: Mapped[int] = mapped_column(Integer, default=1)
    phone: Mapped[str] = mapped_column(String(20), default="")
    blood_group: Mapped[str] = mapped_column(String(5), default="")
    home_address: Mapped[str] = mapped_column(Text, default="")
    medical_notes: Mapped[str] = mapped_column(Text, default="")
    gym_blocked_until: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="profile")
    guardians: Mapped[list["Guardian"]] = relationship(back_populates="profile", order_by="Guardian.id",
                                                        cascade="all, delete-orphan")


class Guardian(IdMixin, Base):
    __tablename__ = "guardians"
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.user_id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    relation: Mapped[str] = mapped_column(String(40))
    phone: Mapped[str] = mapped_column(String(20))
    approved: Mapped[bool] = mapped_column(Boolean, default=True)

    profile: Mapped[StudentProfile] = relationship(back_populates="guardians")


class RefreshToken(IdMixin, CreatedMixin, Base):
    __tablename__ = "refresh_tokens"
    jti: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class Allocation(IdMixin, Base):
    __tablename__ = "allocations"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    bed_id: Mapped[int] = mapped_column(ForeignKey("beds.id"), index=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    start_at: Mapped[datetime] = mapped_column(UTCDateTime)
    end_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    allotted_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    end_reason: Mapped[str | None] = mapped_column(String(30), nullable=True)

    bed: Mapped[Bed] = relationship()
    student: Mapped[User] = relationship(foreign_keys=[student_id])


# One active bed per student and one active student per bed, enforced by the database.
Index("uq_alloc_student_active", Allocation.student_id, unique=True,
      sqlite_where=text("active = 1"), postgresql_where=text("active"))
Index("uq_alloc_bed_active", Allocation.bed_id, unique=True,
      sqlite_where=text("active = 1"), postgresql_where=text("active"))


class RoomChangeRequest(IdMixin, CreatedMixin, Base):
    __tablename__ = "room_change_requests"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    reason: Mapped[str] = mapped_column(Text)
    preferred_room: Mapped[str | None] = mapped_column(String(40), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="PENDING")
    decided_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    decision_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    new_bed_id: Mapped[int | None] = mapped_column(ForeignKey("beds.id"), nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])


class Notification(IdMixin, CreatedMixin, Base):
    __tablename__ = "notifications"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    type: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text, default="")
    entity: Mapped[str | None] = mapped_column(String(40), nullable=True)
    entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)


class MessageLog(IdMixin, CreatedMixin, Base):
    """Every email/SMS goes through the provider interface; the default provider only logs here."""
    __tablename__ = "message_logs"
    channel: Mapped[str] = mapped_column(String(10))
    recipient: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text)


class AuditLog(IdMixin, CreatedMixin, Base):
    __tablename__ = "audit_logs"
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    action: Mapped[str] = mapped_column(String(60), index=True)
    entity: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[Any] = mapped_column(JSON)


class EmergencyContact(IdMixin, Base):
    __tablename__ = "emergency_contacts"
    name: Mapped[str] = mapped_column(String(120))
    label: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(30))
    hostel_id: Mapped[int | None] = mapped_column(ForeignKey("hostels.id"), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0)


class Notice(IdMixin, CreatedMixin, Base):
    __tablename__ = "notices"
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    hostel_id: Mapped[int | None] = mapped_column(ForeignKey("hostels.id"), nullable=True, index=True)
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))

    author: Mapped[User] = relationship()

    @property
    def author_name(self) -> str:
        return self.author.full_name if self.author else ""


class Fee(IdMixin, CreatedMixin, Base):
    __tablename__ = "fees"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    hostel_id: Mapped[int] = mapped_column(ForeignKey("hostels.id"), index=True)
    semester: Mapped[str] = mapped_column(String(40))
    amount: Mapped[int] = mapped_column(Integer)
    due_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(10), default="PENDING")
    created_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)

    student: Mapped[User] = relationship(foreign_keys=[student_id])
