"""In-app notifications + email/SMS provider interface (default provider only logs)."""
import logging
from typing import Iterable, Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import MessageLog, Notification, User
from app.models.enums import Role

log = logging.getLogger("hmv.messages")


class MessageProvider(Protocol):
    def send(self, db: Session, channel: str, recipient: str, body: str) -> None: ...


class LogOnlyProvider:
    """No paid service: writes the message to the log table and the app log."""

    def send(self, db: Session, channel: str, recipient: str, body: str) -> None:
        log.info("[mock %s] to=%s %s", channel, recipient, body)
        db.add(MessageLog(channel=channel, recipient=recipient, body=body))


provider: MessageProvider = LogOnlyProvider()


def send_sms(db: Session, phone: str, body: str) -> None:
    provider.send(db, "SMS", phone, body)


def send_email(db: Session, email: str, body: str) -> None:
    provider.send(db, "EMAIL", email, body)


def notify(db: Session, user_ids: Iterable[int], type_: str, title: str, body: str = "",
           entity: str | None = None, entity_id: int | None = None) -> None:
    for uid in set(user_ids):
        db.add(Notification(user_id=uid, type=type_, title=title, body=body, entity=entity, entity_id=entity_id))


def wardens_of(db: Session, hostel_id: int) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == Role.WARDEN, User.hostel_id == hostel_id,
                                                  User.is_active.is_(True))))


def guards_of(db: Session, hostel_id: int) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == Role.GUARD, User.hostel_id == hostel_id,
                                                  User.is_active.is_(True))))


def chiefs(db: Session) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == Role.CHIEF_WARDEN, User.is_active.is_(True))))


def staff_of(db: Session, facility: str) -> list[int]:
    return list(db.scalars(select(User.id).where(User.role == Role.STAFF, User.facility == facility,
                                                  User.is_active.is_(True))))
