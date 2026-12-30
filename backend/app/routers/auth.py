from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import bearer, get_current_user, user_from_token
from app.core.errors import AppError
from app.core.security import (create_access_token, create_refresh_token, decode_token, hash_password,
                               login_limiter, validate_password_strength, verify_password)
from app.core.timeutil import now_utc
from app.models import RefreshToken, User
from app.schemas.auth import ChangePasswordIn, LoginIn, LogoutIn, RefreshIn, TokenOut, UserOut
from app.schemas.common import Message

router = APIRouter(prefix="/auth", tags=["Auth"])


def _issue(db: Session, user: User) -> TokenOut:
    access, exp = create_access_token(user.id, user.role)
    refresh, jti, rexp = create_refresh_token(user.id)
    db.add(RefreshToken(jti=jti, user_id=user.id, expires_at=rexp))
    db.commit()
    return TokenOut(access_token=access, refresh_token=refresh, expires_at=exp, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    login_limiter.hit(request.client.host if request.client else "unknown")
    username = body.username.strip()
    user = db.scalar(select(User).where(or_(func.lower(User.email) == username.lower(), User.roll_no == username)))
    now = now_utc()
    if user and user.locked_until and user.locked_until > now:
        mins = max(1, int((user.locked_until - now).total_seconds() // 60) + 1)
        raise AppError(403, "ACCOUNT_LOCKED", f"Too many wrong passwords. Try again in {mins} minutes.")
    if not user or not verify_password(body.password, user.password_hash):
        if user:
            user.failed_login_attempts += 1
            if user.failed_login_attempts >= settings.max_failed_logins:
                user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
                user.failed_login_attempts = 0
            db.commit()
        raise AppError(401, "INVALID_CREDENTIALS", "Wrong email/roll number or password.")
    if not user.is_active:
        raise AppError(403, "ACCOUNT_DISABLED", "This account is disabled. Contact the chief warden.")
    user.failed_login_attempts = 0
    user.locked_until = None
    return _issue(db, user)


@router.post("/refresh", response_model=TokenOut)
def refresh(body: RefreshIn, db: Session = Depends(get_db)):
    payload = decode_token(body.refresh_token, "refresh")
    row = db.scalar(select(RefreshToken).where(RefreshToken.jti == payload["jti"]))
    if not row or row.revoked or row.expires_at < now_utc():
        raise AppError(401, "INVALID_TOKEN", "Session expired. Please log in again.")
    user = db.get(User, row.user_id)
    if not user or not user.is_active:
        raise AppError(401, "INVALID_TOKEN", "Account not found or disabled.")
    row.revoked = True  # rotate
    return _issue(db, user)


@router.post("/logout", response_model=Message)
def logout(body: LogoutIn | None = None, creds: HTTPAuthorizationCredentials | None = Depends(bearer),
           db: Session = Depends(get_db)):
    if body and body.refresh_token:
        payload = decode_token(body.refresh_token, "refresh")
        db.execute(update(RefreshToken).where(RefreshToken.jti == payload["jti"]).values(revoked=True))
    elif creds:
        user = user_from_token(db, creds.credentials)
        db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True))
    else:
        raise AppError(401, "NOT_AUTHENTICATED", "Send the refresh token or log in.")
    db.commit()
    return Message(message="Logged out.")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password", response_model=Message)
def change_password(body: ChangePasswordIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise AppError(400, "WRONG_PASSWORD", "Current password is wrong.", {"current_password": "Wrong password"})
    if body.current_password == body.new_password:
        raise AppError(422, "SAME_PASSWORD", "New password must be different.", {"new_password": "Must be different"})
    validate_password_strength(body.new_password)
    user.password_hash = hash_password(body.new_password)
    user.must_change_password = False
    # sign out other sessions
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True))
    db.commit()
    return Message(message="Password changed. Please log in again on other devices.")
