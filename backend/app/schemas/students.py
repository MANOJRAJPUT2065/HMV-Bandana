from pydantic import BaseModel, Field

from app.models.enums import Facility, Role
from app.schemas.common import DT, ORM


class GuardianIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    relation: str = Field(min_length=2, max_length=40)
    phone: str = Field(pattern=r"^\+?[0-9 -]{10,15}$")
    approved: bool | None = None


class GuardianOut(ORM):
    id: int
    name: str
    relation: str
    phone: str
    approved: bool


class RoomInfo(BaseModel):
    allocation_id: int
    bed_id: int
    bed_label: str
    room_id: int
    room_number: str
    floor: int


class StudentOut(BaseModel):
    id: int
    email: str
    roll_no: str | None
    full_name: str
    hostel_id: int | None
    hostel_name: str | None
    is_active: bool
    course: str | None = None
    year: int | None = None
    blood_group: str | None = None
    # private fields: null when the viewer may not see them
    phone: str | None = None
    home_address: str | None = None
    medical_notes: str | None = None
    room: RoomInfo | None = None
    guardians: list[GuardianOut] = []
    temporary_password: str | None = None


class StudentCreate(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    roll_no: str = Field(min_length=2, max_length=30)
    full_name: str = Field(min_length=2, max_length=120)
    hostel_id: int | None = None
    password: str | None = None
    course: str = ""
    year: int = Field(1, ge=1, le=6)
    phone: str = ""
    blood_group: str = ""
    home_address: str = ""
    medical_notes: str = ""
    guardians: list[GuardianIn] = Field(default_factory=list, max_length=2)


class StudentUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=120)
    course: str | None = None
    year: int | None = Field(None, ge=1, le=6)
    phone: str | None = None
    blood_group: str | None = None
    home_address: str | None = None
    medical_notes: str | None = None
    is_active: bool | None = None
    guardians: list[GuardianIn] | None = Field(None, max_length=2)


class UserCreate(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    full_name: str = Field(min_length=2, max_length=120)
    role: Role
    hostel_id: int | None = None
    facility: Facility | None = None
    roll_no: str | None = None
    password: str | None = None


class UserUpdate(BaseModel):
    full_name: str | None = None
    role: Role | None = None
    hostel_id: int | None = None
    facility: Facility | None = None
    is_active: bool | None = None


class UserAdminOut(ORM):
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
    temporary_password: str | None = None
