from pydantic import BaseModel, Field

from app.models.enums import GateDirection, GateResult, OutpassType, RequestDecision
from app.schemas.common import DT, ORM, InDT, UserBrief


class OutpassIn(BaseModel):
    type: OutpassType
    start_at: InDT
    end_at: InDT
    destination: str = Field(min_length=2, max_length=200)
    reason: str = Field("", max_length=1000)


class OutpassDecision(BaseModel):
    decision: RequestDecision
    note: str | None = Field(None, max_length=500)


class OnMyWayIn(BaseModel):
    eta: InDT


class OutpassOut(ORM):
    id: int
    student: UserBrief
    hostel_id: int
    type: str
    status: str
    start_at: DT
    end_at: DT
    destination: str
    reason: str
    guardian_confirmed: bool
    guardian_confirmed_at: DT | None
    decided_by: int | None
    decided_at: DT | None
    decision_note: str | None
    out_at: DT | None
    in_at: DT | None
    eta: DT | None
    on_my_way_at: DT | None
    late_at: DT | None
    created_at: DT


class QrOut(BaseModel):
    token: str
    expires_at: DT


class GateScanIn(BaseModel):
    token: str
    direction: GateDirection


class GateScanOut(BaseModel):
    result: GateResult
    reason: str
    student: UserBrief | None = None
    outpass_id: int | None = None


class GateLogOut(ORM):
    id: int
    hostel_id: int
    guard_id: int
    kind: str
    direction: str
    result: str
    reason: str
    outpass_id: int | None
    visit_id: int | None
    student: UserBrief | None
    created_at: DT
