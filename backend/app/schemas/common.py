from datetime import datetime
from typing import Annotated, Generic, TypeVar

from pydantic import AfterValidator, BaseModel, ConfigDict, PlainSerializer

from app.core.timeutil import IST, ensure_aware

T = TypeVar("T")

# Output: ISO 8601 with +05:30 offset. Input: naive values are read as Asia/Kolkata.
DT = Annotated[datetime, PlainSerializer(lambda d: d.astimezone(IST).isoformat(), return_type=str)]
InDT = Annotated[datetime, AfterValidator(ensure_aware)]
Money = Annotated[float, PlainSerializer(lambda v: float(v), return_type=float)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class Message(BaseModel):
    message: str


class UserBrief(ORM):
    id: int
    full_name: str
    roll_no: str | None = None
    hostel_id: int | None = None
    hostel_name: str | None = None
