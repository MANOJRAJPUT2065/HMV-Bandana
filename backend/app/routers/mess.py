from datetime import date as Date
from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles, require_staff)
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.timeutil import ist_at, parse_hhmm, today_ist, week_start_ist
from app.models import DietRequest, Hostel, MessFeedback, MessMenu, User
from app.models.enums import Facility, Meal, RequestDecision, RequestStatus, Role
from app.schemas.common import Page, UserBrief
from app.schemas.mess_gym import (DietDecision, DietIn, DietOut, FeedbackIn, FeedbackOut, HeadcountOut, MealCount,
                                  MenuDay, MenuIn, MenuOut)
from app.services.notify import notify, staff_of
from app.services.outpass_rules import students_on_leave

router = APIRouter(prefix="/mess", tags=["Mess"])
mess_staff = require_staff(Facility.MESS)
MEAL_TIMES = {Meal.BREAKFAST: "08:00", Meal.LUNCH: "13:00", Meal.SNACKS: "17:00", Meal.DINNER: "20:30"}


def _hostel_for(user: User, hostel_id: int | None, db: Session) -> int:
    hid = hostel_id or user.hostel_id
    if not hid:
        raise bad_request("HOSTEL_REQUIRED", "Choose a hostel.", {"hostel_id": "Required"})
    if not db.get(Hostel, hid):
        raise not_found("Hostel")
    return hid


@router.get("/menu", response_model=MenuOut)
def get_menu(hostel_id: int | None = None, week_start: Date | None = None, user: User = Depends(get_current_user),
             db: Session = Depends(get_db)):
    hid = _hostel_for(user, hostel_id, db)
    ws = week_start_ist(week_start) if week_start else week_start_ist()
    rows = db.scalars(select(MessMenu).where(MessMenu.hostel_id == hid, MessMenu.week_start == ws)).all()
    template = False
    if not rows:  # fall back to the latest earlier week so the app always shows a menu
        prev = db.scalar(select(func.max(MessMenu.week_start)).where(MessMenu.hostel_id == hid,
                                                                     MessMenu.week_start <= ws))
        if prev:
            rows = db.scalars(select(MessMenu).where(MessMenu.hostel_id == hid, MessMenu.week_start == prev)).all()
            template = True
    by_day = {r.day_of_week: r for r in rows}
    days = []
    for d in range(7):
        r = by_day.get(d)
        days.append(MenuDay(day_of_week=d, date=ws + timedelta(days=d), breakfast=r.breakfast if r else "",
                            lunch=r.lunch if r else "", snacks=r.snacks if r else "", dinner=r.dinner if r else ""))
    return MenuOut(hostel_id=hid, week_start=ws, is_template=template, days=days)


@router.put("/menu", response_model=MenuOut)
def put_menu(body: MenuIn, user: User = Depends(mess_staff), db: Session = Depends(get_db)):
    if not db.get(Hostel, body.hostel_id):
        raise not_found("Hostel")
    ws = week_start_ist(body.week_start)
    existing = {r.day_of_week: r for r in db.scalars(select(MessMenu).where(MessMenu.hostel_id == body.hostel_id,
                                                                            MessMenu.week_start == ws))}
    for d in body.days:
        r = existing.get(d.day_of_week) or MessMenu(hostel_id=body.hostel_id, week_start=ws, day_of_week=d.day_of_week)
        r.breakfast, r.lunch, r.snacks, r.dinner = d.breakfast, d.lunch, d.snacks, d.dinner
        db.add(r)
    db.commit()
    return get_menu(body.hostel_id, ws, user, db)


@router.post("/feedback", response_model=FeedbackOut, status_code=201)
def feedback(body: FeedbackIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    if body.date > today_ist():
        raise bad_request("FUTURE_DATE", "You can only rate meals that have been served.")
    if body.date < today_ist() - timedelta(days=7):
        raise bad_request("TOO_OLD", "Meals can be rated up to 7 days later.")
    fb = MessFeedback(student_id=user.id, hostel_id=user.hostel_id, date=body.date, meal=body.meal,
                      rating=body.rating, comment=body.comment)
    db.add(fb)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("FEEDBACK_EXISTS", "You have already rated this meal.")
    return fb


@router.get("/feedback", response_model=Page[FeedbackOut])
def list_feedback(hostel_id: int | None = None, date: Date | None = None, meal: Meal | None = None,
                  params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    stmt = select(MessFeedback).order_by(MessFeedback.date.desc(), MessFeedback.id.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(MessFeedback.student_id == user.id)
    elif user.role == Role.WARDEN:
        stmt = stmt.where(MessFeedback.hostel_id == user.hostel_id)
    elif not (user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.MESS)):
        raise forbidden()
    elif hostel_id:
        stmt = stmt.where(MessFeedback.hostel_id == hostel_id)
    if date:
        stmt = stmt.where(MessFeedback.date == date)
    if meal:
        stmt = stmt.where(MessFeedback.meal == meal)
    return paginate(db, stmt, params)


@router.post("/diet-requests", response_model=DietOut, status_code=201)
def diet_request(body: DietIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    if db.scalar(select(DietRequest.id).where(DietRequest.student_id == user.id,
                                              DietRequest.status == RequestStatus.PENDING)):
        raise conflict("REQUEST_PENDING", "You already have a pending diet request.")
    r = DietRequest(student_id=user.id, hostel_id=user.hostel_id, diet_type=body.diet_type, details=body.details)
    db.add(r)
    db.flush()
    notify(db, staff_of(db, Facility.MESS), "DIET_REQUESTED", "Special diet request",
           f"{user.full_name}: {body.diet_type}", "diet_request", r.id)
    db.commit()
    return r


@router.get("/diet-requests", response_model=Page[DietOut])
def list_diet(status: RequestStatus | None = None, hostel_id: int | None = None,
              params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    stmt = select(DietRequest).order_by(DietRequest.created_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(DietRequest.student_id == user.id)
    elif user.role == Role.WARDEN:
        stmt = stmt.where(DietRequest.hostel_id == user.hostel_id)
    elif not (user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.MESS)):
        raise forbidden()
    elif hostel_id:
        stmt = stmt.where(DietRequest.hostel_id == hostel_id)
    if status:
        stmt = stmt.where(DietRequest.status == status)
    return paginate(db, stmt, params)


@router.patch("/diet-requests/{request_id}", response_model=DietOut)
def decide_diet(request_id: int, body: DietDecision, user: User = Depends(mess_staff), db: Session = Depends(get_db)):
    r = db.get(DietRequest, request_id)
    if not r:
        raise not_found("Diet request")
    if r.status != RequestStatus.PENDING:
        raise bad_request("ALREADY_DECIDED", "This request has already been decided.")
    r.status = RequestStatus.APPROVED if body.decision == RequestDecision.APPROVE else RequestStatus.REJECTED
    r.decided_by, r.decision_note = user.id, body.note
    notify(db, [r.student_id], "DIET_DECIDED", f"Diet request {r.status.lower()}", body.note or "",
           "diet_request", r.id)
    db.commit()
    return r


@router.get("/headcount", response_model=HeadcountOut)
def headcount(hostel_id: int | None = None, date: Date | None = None, user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    """Meals per hostel for a day; students on an outpass are marked off for those meals."""
    if user.role == Role.WARDEN:
        ensure_hostel_access(user, hostel_id or user.hostel_id)
    elif not (user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.MESS)):
        raise forbidden()
    hid = _hostel_for(user, hostel_id, db)
    d = date or today_ist()
    students = db.scalars(select(User).where(User.role == Role.STUDENT, User.hostel_id == hid,
                                             User.is_active.is_(True))).all()
    by_id = {s.id: s for s in students}
    meals = []
    for meal, hhmm in MEAL_TIMES.items():
        off = students_on_leave(db, ist_at(d, parse_hhmm(hhmm)), None, list(by_id))
        meals.append(MealCount(meal=meal, residents=len(students), off=len(off), expected=len(students) - len(off),
                               off_students=[UserBrief.model_validate(by_id[i]) for i in sorted(off)]))
    return HeadcountOut(hostel_id=hid, date=d, meals=meals)
