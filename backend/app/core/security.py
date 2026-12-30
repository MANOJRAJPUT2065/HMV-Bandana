import re
import secrets
import threading
import time as _time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta

import bcrypt
import jwt

from app.core.config import settings
from app.core.errors import AppError
from app.core.timeutil import now_utc


# ---------- passwords ----------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=settings.bcrypt_rounds)).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


PASSWORD_RULE = "At least 8 characters with a letter, a number and a symbol."


def validate_password_strength(password: str) -> None:
    ok = (
        len(password) >= 8
        and re.search(r"[A-Za-z]", password)
        and re.search(r"\d", password)
        and re.search(r"[^A-Za-z0-9]", password)
    )
    if not ok:
        raise AppError(422, "WEAK_PASSWORD", f"Password too weak. {PASSWORD_RULE}", {"new_password": PASSWORD_RULE})


# ---------- JWT ----------
def _encode(payload: dict, secret: str) -> str:
    return jwt.encode(payload, secret, algorithm=settings.jwt_algorithm)


def create_access_token(user_id: int, role: str) -> tuple[str, datetime]:
    exp = now_utc() + timedelta(minutes=settings.access_token_minutes)
    token = _encode({"sub": str(user_id), "role": role, "typ": "access", "exp": exp}, settings.jwt_secret)
    return token, exp


def create_refresh_token(user_id: int) -> tuple[str, str, datetime]:
    jti = uuid.uuid4().hex
    exp = now_utc() + timedelta(days=settings.refresh_token_days)
    token = _encode({"sub": str(user_id), "jti": jti, "typ": "refresh", "exp": exp}, settings.jwt_secret)
    return token, jti, exp


def decode_token(token: str, expected_type: str) -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError:
        raise AppError(401, "TOKEN_EXPIRED", "Your session has expired. Please log in again.")
    except jwt.InvalidTokenError:
        raise AppError(401, "INVALID_TOKEN", "Invalid authentication token.")
    if payload.get("typ") != expected_type:
        raise AppError(401, "INVALID_TOKEN", "Invalid authentication token.")
    return payload


# ---------- gate QR tokens (separate secret, 60 s) ----------
def create_qr_token(outpass_id: int, hostel_id: int) -> tuple[str, str, datetime]:
    jti = uuid.uuid4().hex
    exp = now_utc() + timedelta(seconds=settings.qr_token_seconds)
    token = _encode({"op": outpass_id, "h": hostel_id, "jti": jti, "typ": "qr", "exp": exp}, settings.qr_secret)
    return token, jti, exp


class QRTokenError(Exception):
    def __init__(self, reason: str):
        self.reason = reason


def decode_qr_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.qr_secret, algorithms=[settings.jwt_algorithm])
    except jwt.ExpiredSignatureError:
        raise QRTokenError("TOKEN_EXPIRED")
    except jwt.InvalidTokenError:
        raise QRTokenError("INVALID_TOKEN")
    if payload.get("typ") != "qr":
        raise QRTokenError("INVALID_TOKEN")
    return payload


def random_digits(n: int = 6) -> str:
    return "".join(secrets.choice("0123456789") for _ in range(n))


# ---------- login rate limit (per client IP, sliding 60 s window) ----------
class RateLimiter:
    def __init__(self, limit_per_minute: int):
        self.limit = limit_per_minute
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str) -> None:
        now = _time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > 60:
                q.popleft()
            if len(q) >= self.limit:
                raise AppError(429, "RATE_LIMITED", "Too many login attempts. Please wait a minute and try again.")
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter(settings.login_rate_limit_per_minute)
