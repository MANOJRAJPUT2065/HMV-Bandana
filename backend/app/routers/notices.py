from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, paginate, require_roles
from app.core.errors import bad_request, forbidden, not_found
from app.core.timeutil import now_utc
from app.models import Hostel, Notice, User
from app.models.enums import Role
from app.schemas.common import Page
from app.schemas.misc import NoticeIn, NoticeOut, NoticeUpdate
from app.services.notify import notify
from app.models.enums import Role as R

router = APIRouter(tags=["Notices"])
authors = require_roles(Role.WARDEN, Role.CHIEF_WARDEN)


@router.get("/notices", response_model=Page[NoticeOut])
def list_notices(hostel_id: int | None = None, include_expired: bool = False,
                 params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    stmt = select(Notice).order_by(Notice.pinned.desc(), Notice.created_at.desc())
    if user.role == Role.CHIEF_WARDEN:
        if hostel_id:
            stmt = stmt.where(or_(Notice.hostel_id == hostel_id, Notice.hostel_id.is_(None)))
    elif user.hostel_id:
        stmt = stmt.where(or_(Notice.hostel_id == user.hostel_id, Notice.hostel_id.is_(None)))
    else:
        stmt = stmt.where(Notice.hostel_id.is_(None))
    if not (include_expired and user.role in (Role.WARDEN, Role.CHIEF_WARDEN)):
        stmt = stmt.where(or_(Notice.expires_at.is_(None), Notice.expires_at > now_utc()))
    return paginate(db, stmt, params)


@router.post("/notices", response_model=NoticeOut, status_code=201)
def create_notice(body: NoticeIn, user: User = Depends(authors), db: Session = Depends(get_db)):
    if user.role == Role.WARDEN:
        if body.hostel_id not in (None, user.hostel_id):
            raise forbidden("Wardens can only post to their own hostel.", code="FORBIDDEN_HOSTEL")
        hostel_id = user.hostel_id
    else:
        hostel_id = body.hostel_id
        if hostel_id and not db.get(Hostel, hostel_id):
            raise not_found("Hostel")
    if body.expires_at and body.expires_at <= now_utc():
        raise bad_request("INVALID_EXPIRY", "Expiry must be in the future.", {"expires_at": "In the past"})
    n = Notice(title=body.title, body=body.body, hostel_id=hostel_id, pinned=body.pinned, expires_at=body.expires_at,
               created_by=user.id)
    db.add(n)
    db.flush()
    stmt = select(User.id).where(User.role == R.STUDENT, User.is_active.is_(True))
    if hostel_id:
        stmt = stmt.where(User.hostel_id == hostel_id)
    notify(db, db.scalars(stmt).all(), "NOTICE", f"Notice: {body.title}", body.body[:140], "notice", n.id)
    db.commit()
    return n


def _editable(db: Session, user: User, notice_id: int) -> Notice:
    n = db.get(Notice, notice_id)
    if not n:
        raise not_found("Notice")
    if user.role == Role.WARDEN and n.hostel_id != user.hostel_id:
        raise forbidden("You can only edit notices of your own hostel.", code="FORBIDDEN_HOSTEL")
    return n


@router.patch("/notices/{notice_id}", response_model=NoticeOut)
def update_notice(notice_id: int, body: NoticeUpdate, user: User = Depends(authors), db: Session = Depends(get_db)):
    n = _editable(db, user, notice_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(n, k, v)
    db.commit()
    return n


@router.delete("/notices/{notice_id}", status_code=204)
def delete_notice(notice_id: int, user: User = Depends(authors), db: Session = Depends(get_db)):
    n = _editable(db, user, notice_id)
    db.delete(n)
    db.commit()
