from dataclasses import dataclass

from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import AppError, forbidden
from app.core.security import decode_token
from app.models import User
from app.models.enums import Facility, Role

bearer = HTTPBearer(auto_error=False)

# Routes reachable while a password change is still required.
_PASSWORD_CHANGE_ALLOWED = {"/api/v1/auth/me", "/api/v1/auth/change-password", "/api/v1/auth/logout"}


def user_from_token(db: Session, token: str) -> User:
    payload = decode_token(token, "access")
    user = db.get(User, int(payload["sub"]))
    if not user or not user.is_active:
        raise AppError(401, "INVALID_TOKEN", "Account not found or disabled.")
    return user


def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if not creds or creds.scheme.lower() != "bearer":
        raise AppError(401, "NOT_AUTHENTICATED", "Please log in.")
    user = user_from_token(db, creds.credentials)
    if user.must_change_password and request.url.path not in _PASSWORD_CHANGE_ALLOWED:
        raise AppError(403, "PASSWORD_CHANGE_REQUIRED", "Please change your password before continuing.")
    return user


def require_roles(*roles: Role):
    def _dep(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise forbidden()
        return user
    return _dep


def require_staff(*facilities: Facility, allow_chief: bool = True):
    """STAFF of one of the given facilities (chief warden allowed by default)."""
    def _dep(user: User = Depends(get_current_user)) -> User:
        if allow_chief and user.role == Role.CHIEF_WARDEN:
            return user
        if user.role != Role.STAFF or user.facility not in facilities:
            raise forbidden("Only the facility's staff can do this.")
        return user
    return _dep


def ensure_hostel_access(user: User, hostel_id: int | None) -> None:
    """Chief: all hostels. Warden/guard: only their own. Everyone else: no hostel-wide access."""
    if user.role == Role.CHIEF_WARDEN:
        return
    if user.role in (Role.WARDEN, Role.GUARD) and user.hostel_id is not None and user.hostel_id == hostel_id:
        return
    raise forbidden("You can only access your own hostel.", code="FORBIDDEN_HOSTEL")


def is_chief(user: User) -> bool:
    return user.role == Role.CHIEF_WARDEN


@dataclass
class PageParams:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


def page_params(page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100)) -> PageParams:
    return PageParams(page, page_size)


def paginate(db: Session, stmt, params: PageParams, serialize=None) -> dict:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    rows = db.scalars(stmt.offset(params.offset).limit(params.page_size)).unique().all()
    items = [serialize(r) for r in rows] if serialize else list(rows)
    return {"items": items, "total": total, "page": params.page, "page_size": params.page_size}


def paginate_list(items: list, params: PageParams) -> dict:
    return {
        "items": items[params.offset: params.offset + params.page_size],
        "total": len(items),
        "page": params.page,
        "page_size": params.page_size,
    }
