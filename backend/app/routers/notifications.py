from fastapi import APIRouter, Depends
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, paginate
from app.core.errors import not_found
from app.core.timeutil import now_utc
from app.models import Notification, User
from app.schemas.common import Message, Page
from app.schemas.misc import NotificationOut, UnreadCount

router = APIRouter(tags=["Notifications"])


@router.get("/notifications", response_model=Page[NotificationOut])
def list_notifications(unread: bool | None = None, params: PageParams = Depends(page_params),
                       user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc(),
                                                                                Notification.id.desc())
    if unread:
        stmt = stmt.where(Notification.read_at.is_(None))
    return paginate(db, stmt, params)


@router.get("/notifications/unread-count", response_model=UnreadCount)
def unread_count(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(func.count(Notification.id)).where(Notification.user_id == user.id,
                                                            Notification.read_at.is_(None))) or 0
    return UnreadCount(unread=n)


@router.post("/notifications/read-all", response_model=Message)
def read_all(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))
               .values(read_at=now_utc()))
    db.commit()
    return Message(message="All notifications marked as read.")


@router.post("/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    n = db.get(Notification, notification_id)
    if not n or n.user_id != user.id:
        raise not_found("Notification")
    if not n.read_at:
        n.read_at = now_utc()
        db.commit()
    return n
