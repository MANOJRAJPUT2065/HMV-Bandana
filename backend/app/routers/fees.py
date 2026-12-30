from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, ensure_hostel_access, page_params, paginate, require_roles
from app.core.errors import not_found
from app.core.timeutil import today_ist
from app.models import Fee, User
from app.models.enums import FeeStatus, Role
from app.schemas.common import Page
from app.schemas.misc import FeeIn, FeeOut, FeeUpdate
from app.services.notify import notify

router = APIRouter(tags=["Fees"])
managers = require_roles(Role.WARDEN, Role.CHIEF_WARDEN)


def _out(f: Fee) -> FeeOut:
    out = FeeOut.model_validate(f)
    out.overdue = f.status == FeeStatus.PENDING and f.due_date < today_ist()
    return out


@router.get("/fees/me", response_model=list[FeeOut])
def my_fees(user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    return [_out(f) for f in db.scalars(select(Fee).where(Fee.student_id == user.id).order_by(Fee.due_date.desc()))]


@router.get("/fees", response_model=Page[FeeOut])
def list_fees(hostel_id: int | None = None, status: FeeStatus | None = None, student_id: int | None = None,
              params: PageParams = Depends(page_params), user: User = Depends(managers), db: Session = Depends(get_db)):
    stmt = select(Fee).order_by(Fee.due_date.desc(), Fee.id)
    if user.role == Role.WARDEN:
        hostel_id = user.hostel_id
    if hostel_id:
        stmt = stmt.where(Fee.hostel_id == hostel_id)
    if status:
        stmt = stmt.where(Fee.status == status)
    if student_id:
        stmt = stmt.where(Fee.student_id == student_id)
    return paginate(db, stmt, params, _out)


@router.post("/fees", response_model=FeeOut, status_code=201)
def create_fee(body: FeeIn, user: User = Depends(managers), db: Session = Depends(get_db)):
    s = db.get(User, body.student_id)
    if not s or s.role != Role.STUDENT:
        raise not_found("Student")
    ensure_hostel_access(user, s.hostel_id)
    f = Fee(student_id=s.id, hostel_id=s.hostel_id, semester=body.semester, amount=body.amount,
            due_date=body.due_date, status=body.status, created_by=user.id)
    db.add(f)
    db.flush()
    notify(db, [s.id], "FEE_ADDED", f"Hostel fee: {body.semester}", f"₹{body.amount} due {body.due_date}", "fee", f.id)
    db.commit()
    return _out(f)


@router.patch("/fees/{fee_id}", response_model=FeeOut)
def update_fee(fee_id: int, body: FeeUpdate, user: User = Depends(managers), db: Session = Depends(get_db)):
    f = db.get(Fee, fee_id)
    if not f:
        raise not_found("Fee")
    ensure_hostel_access(user, f.hostel_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(f, k, v)
    db.commit()
    return _out(f)
