from pydantic import BaseModel, Field

from app.schemas.common import DT, ORM


class LoginIn(BaseModel):
    username: str = Field(min_length=1, description="Email or roll number")
    password: str = Field(min_length=1)


class RefreshIn(BaseModel):
    refresh_token: str


class LogoutIn(BaseModel):
    refresh_token: str | None = None


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


class UserOut(ORM):
    id: int
    email: str
    roll_no: str | None
    full_name: str
    role: str
    hostel_id: int | None
    hostel_name: str | None
    facility: str | None
    is_active: bool
    must_change_password: bool
    created_at: DT


class TokenOut(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_at: DT
    user: UserOut
