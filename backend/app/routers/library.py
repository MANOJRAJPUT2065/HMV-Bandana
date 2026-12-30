from datetime import date as Date
from datetime import time, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, get_current_user, page_params, paginate, require_roles, require_staff
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.timeutil import ist_at, now_utc, parse_hhmm, today_ist
from app.models import Book, BookIssue, BookReservation, ReadingSeat, SeatBooking, User
from app.models.enums import Facility, ReservationStatus, Role
from app.schemas.cafe_library import (BookIn, BookOut, BookUpdate, IssueIn, IssueOut, ReservationIn, ReservationOut,
                                      SeatBookingIn, SeatBookingOut, SeatOut, SeatSlot)
from app.schemas.common import Page, UserBrief
from app.services.library_rules import LOAN_DAYS, MAX_BOOKS, MAX_RENEWALS, days_late, fine_for
from app.services.notify import notify

router = APIRouter(prefix="/library", tags=["Library"])
lib_staff = require_staff(Facility.LIBRARY)
OPEN_RES = (ReservationStatus.WAITING, ReservationStatus.NOTIFIED)
# reading room: 2-hour slots between 06:00 and 23:00 (last one is 22:00-23:00)
SEAT_SLOTS = [(time(h), time(min(h + 2, 23))) for h in range(6, 23, 2)]


def _is_lib_viewer(user: User) -> bool:
    return user.role == Role.CHIEF_WARDEN or (user.role == Role.STAFF and user.facility == Facility.LIBRARY)


def _waiting(db: Session, book_id: int) -> int:
    return db.scalar(select(func.count(BookReservation.id)).where(BookReservation.book_id == book_id,
                                                                  BookReservation.status.in_(OPEN_RES))) or 0


def _book_out(db: Session, b: Book) -> BookOut:
    out = BookOut.model_validate(b)
    out.waiting = _waiting(db, b.id)
    return out


def _issue_out(db: Session, i: BookIssue) -> IssueOut:
    late = days_late(i.due_at, i.returned_at)
    fine = i.fine if i.returned_at else fine_for(i.due_at)
    return IssueOut(id=i.id, book=_book_out(db, i.book), student=UserBrief.model_validate(i.student),
                    issued_at=i.issued_at, due_at=i.due_at, returned_at=i.returned_at, renewals=i.renewals,
                    fine=fine, overdue=i.returned_at is None and late > 0, days_late=late)


# ---------- books ----------
@router.get("/books", response_model=Page[BookOut])
def search_books(q: str | None = None, available: bool | None = None, params: PageParams = Depends(page_params),
                 _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(Book).order_by(Book.title)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(Book.title).like(like), func.lower(Book.author).like(like),
                              func.lower(Book.isbn).like(like), func.lower(Book.subject).like(like)))
    if available is True:
        stmt = stmt.where(Book.available_copies > 0)
    return paginate(db, stmt, params, lambda b: _book_out(db, b))


@router.post("/books", response_model=BookOut, status_code=201)
def add_book(body: BookIn, _: User = Depends(lib_staff), db: Session = Depends(get_db)):
    if db.scalar(select(Book.id).where(Book.isbn == body.isbn)):
        raise conflict("ISBN_EXISTS", "A book with this ISBN already exists.")
    b = Book(**body.model_dump(), available_copies=body.total_copies)
    db.add(b)
    db.commit()
    return _book_out(db, b)


@router.patch("/books/{book_id}", response_model=BookOut)
def update_book(book_id: int, body: BookUpdate, _: User = Depends(lib_staff), db: Session = Depends(get_db)):
    b = db.get(Book, book_id)
    if not b:
        raise not_found("Book")
    data = body.model_dump(exclude_unset=True)
    if "total_copies" in data:
        issued = b.total_copies - b.available_copies
        if data["total_copies"] < issued:
            raise bad_request("COPIES_IN_USE", f"{issued} copies are issued; total cannot be lower.")
        b.available_copies = data["total_copies"] - issued
    for k, v in data.items():
        setattr(b, k, v)
    db.commit()
    return _book_out(db, b)


# ---------- issues ----------
@router.post("/issues", response_model=IssueOut, status_code=201)
def issue(body: IssueIn, staff: User = Depends(lib_staff), db: Session = Depends(get_db)):
    book = db.get(Book, body.book_id)
    if not book:
        raise not_found("Book")
    student = db.get(User, body.student_id)
    if not student or student.role != Role.STUDENT:
        raise not_found("Student")
    active = db.scalar(select(func.count(BookIssue.id)).where(BookIssue.student_id == student.id,
                                                              BookIssue.returned_at.is_(None))) or 0
    if active >= MAX_BOOKS:
        raise conflict("MAX_BOOKS_ISSUED", "A student can have at most 3 books at a time.")
    if db.scalar(select(BookIssue.id).where(BookIssue.student_id == student.id, BookIssue.book_id == book.id,
                                            BookIssue.returned_at.is_(None))):
        raise conflict("ALREADY_ISSUED", "This student already has a copy of this book.")
    if book.available_copies <= 0:
        raise conflict("BOOK_UNAVAILABLE", "No copies available. The student can reserve it.")
    queue = db.scalars(select(BookReservation).where(BookReservation.book_id == book.id,
                                                     BookReservation.status.in_(OPEN_RES))
                       .order_by(BookReservation.created_at, BookReservation.id)).all()
    mine = next((r for r in queue if r.student_id == student.id), None)
    if queue and len(queue) >= book.available_copies and (mine is None or queue.index(mine) >= book.available_copies):
        raise conflict("BOOK_RESERVED", "This copy is held for a student higher in the reservation queue.")
    if mine:
        mine.status = ReservationStatus.FULFILLED
    now = now_utc()
    i = BookIssue(book_id=book.id, student_id=student.id, issued_at=now, due_at=now + timedelta(days=LOAN_DAYS),
                  issued_by=staff.id)
    book.available_copies -= 1
    db.add(i)
    db.flush()
    notify(db, [student.id], "LIBRARY_ISSUED", f"Issued: {book.title}", f"Return within {LOAN_DAYS} days.",
           "book_issue", i.id)
    db.commit()
    return _issue_out(db, i)


@router.get("/issues", response_model=Page[IssueOut])
def list_issues(active: bool | None = None, student_id: int | None = None, overdue: bool | None = None,
                params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    stmt = select(BookIssue).order_by(BookIssue.issued_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(BookIssue.student_id == user.id)
    elif not _is_lib_viewer(user):
        raise forbidden()
    elif student_id:
        stmt = stmt.where(BookIssue.student_id == student_id)
    if active is not None:
        stmt = stmt.where(BookIssue.returned_at.is_(None) if active else BookIssue.returned_at.is_not(None))
    if overdue:
        stmt = stmt.where(BookIssue.returned_at.is_(None), BookIssue.due_at < now_utc())
    return paginate(db, stmt, params, lambda i: _issue_out(db, i))


def _active_issue(db: Session, issue_id: int) -> BookIssue:
    i = db.get(BookIssue, issue_id)
    if not i:
        raise not_found("Issue")
    if i.returned_at:
        raise bad_request("ALREADY_RETURNED", "This book has already been returned.")
    return i


@router.post("/issues/{issue_id}/return", response_model=IssueOut)
def return_book(issue_id: int, _: User = Depends(lib_staff), db: Session = Depends(get_db)):
    i = _active_issue(db, issue_id)
    now = now_utc()
    i.returned_at = now
    i.fine = fine_for(i.due_at, now)
    i.book.available_copies += 1
    nxt = db.scalar(select(BookReservation).where(BookReservation.book_id == i.book_id,
                                                  BookReservation.status == ReservationStatus.WAITING)
                    .order_by(BookReservation.created_at, BookReservation.id))
    if nxt:
        nxt.status, nxt.notified_at = ReservationStatus.NOTIFIED, now
        notify(db, [nxt.student_id], "LIBRARY_RESERVATION_READY", f"{i.book.title} is available",
               "Collect it from the library desk.", "book_reservation", nxt.id)
    msg = f"Fine ₹{i.fine} to pay at the desk." if i.fine else "Thank you."
    notify(db, [i.student_id], "LIBRARY_RETURNED", f"Returned: {i.book.title}", msg, "book_issue", i.id)
    db.commit()
    return _issue_out(db, i)


@router.post("/issues/{issue_id}/renew", response_model=IssueOut)
def renew(issue_id: int, user: User = Depends(require_roles(Role.STUDENT, Role.STAFF)), db: Session = Depends(get_db)):
    i = _active_issue(db, issue_id)
    if user.role == Role.STUDENT and i.student_id != user.id:
        raise forbidden()
    if user.role == Role.STAFF and user.facility != Facility.LIBRARY:
        raise forbidden()
    if i.renewals >= MAX_RENEWALS:
        raise bad_request("RENEWAL_LIMIT", "A book can be renewed only once.")
    if days_late(i.due_at) > 0:
        raise bad_request("ISSUE_OVERDUE", "Overdue books cannot be renewed. Please return it.")
    if _waiting(db, i.book_id):
        raise bad_request("BOOK_RESERVED", "Another student is waiting for this book, so it cannot be renewed.")
    i.renewals += 1
    i.due_at = i.due_at + timedelta(days=LOAN_DAYS)
    db.commit()
    return _issue_out(db, i)


# ---------- reservations ----------
def _res_out(db: Session, r: BookReservation) -> ReservationOut:
    pos = None
    if r.status in OPEN_RES:
        pos = (db.scalar(select(func.count(BookReservation.id)).where(
            BookReservation.book_id == r.book_id, BookReservation.status.in_(OPEN_RES),
            BookReservation.created_at < r.created_at)) or 0) + 1
    return ReservationOut(id=r.id, book=_book_out(db, r.book), student=UserBrief.model_validate(r.student),
                          status=r.status, position=pos, notified_at=r.notified_at, created_at=r.created_at)


@router.post("/reservations", response_model=ReservationOut, status_code=201)
def reserve(body: ReservationIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    book = db.get(Book, body.book_id)
    if not book:
        raise not_found("Book")
    if book.available_copies > 0 and not _waiting(db, book.id):
        raise bad_request("BOOK_AVAILABLE", "This book is available. Ask at the desk to issue it.")
    if db.scalar(select(BookIssue.id).where(BookIssue.student_id == user.id, BookIssue.book_id == book.id,
                                            BookIssue.returned_at.is_(None))):
        raise conflict("ALREADY_ISSUED", "You already have this book.")
    if db.scalar(select(BookReservation.id).where(BookReservation.student_id == user.id,
                                                  BookReservation.book_id == book.id,
                                                  BookReservation.status.in_(OPEN_RES))):
        raise conflict("ALREADY_RESERVED", "You have already reserved this book.")
    r = BookReservation(book_id=book.id, student_id=user.id)
    db.add(r)
    db.commit()
    return _res_out(db, r)


@router.get("/reservations", response_model=Page[ReservationOut])
def list_reservations(book_id: int | None = None, params: PageParams = Depends(page_params),
                      user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(BookReservation).order_by(BookReservation.created_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(BookReservation.student_id == user.id)
    elif not _is_lib_viewer(user):
        raise forbidden()
    if book_id:
        stmt = stmt.where(BookReservation.book_id == book_id)
    return paginate(db, stmt, params, lambda r: _res_out(db, r))


@router.delete("/reservations/{reservation_id}", response_model=ReservationOut)
def cancel_reservation(reservation_id: int, user: User = Depends(require_roles(Role.STUDENT)),
                       db: Session = Depends(get_db)):
    r = db.get(BookReservation, reservation_id)
    if not r or r.student_id != user.id:
        raise not_found("Reservation")
    if r.status not in OPEN_RES:
        raise bad_request("INVALID_STATUS", "This reservation is no longer open.")
    r.status = ReservationStatus.CANCELLED
    db.commit()
    return _res_out(db, r)


# ---------- reading room ----------
@router.get("/seats", response_model=list[SeatOut])
def seats(date: Date | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    d = date or today_ist()
    bookings = db.scalars(select(SeatBooking).where(SeatBooking.date == d, SeatBooking.cancelled.is_(False))).all()
    taken = {(b.seat_id, b.start_at): b for b in bookings}
    out = []
    for seat in db.scalars(select(ReadingSeat).order_by(ReadingSeat.id)):
        slots = []
        for s, e in SEAT_SLOTS:
            start = ist_at(d, s)
            b = taken.get((seat.id, start))
            slots.append(SeatSlot(start_at=start, end_at=ist_at(d, e), slot_start=s.strftime("%H:%M"),
                                  booked=b is not None, mine=bool(b and b.student_id == user.id)))
        out.append(SeatOut(id=seat.id, label=seat.label, slots=slots))
    return out


def _seat_out(b: SeatBooking) -> SeatBookingOut:
    return SeatBookingOut(id=b.id, seat_id=b.seat_id, seat_label=b.seat.label, student_id=b.student_id, date=b.date,
                          start_at=b.start_at, end_at=b.end_at, cancelled=b.cancelled)


@router.post("/seat-bookings", response_model=SeatBookingOut, status_code=201)
def book_seat(body: SeatBookingIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    seat = db.get(ReadingSeat, body.seat_id)
    if not seat:
        raise not_found("Seat")
    slot = next(((s, e) for s, e in SEAT_SLOTS if s == parse_hhmm(body.slot_start)), None)
    if not slot:
        raise bad_request("INVALID_SLOT", "Choose a 2-hour slot starting 06:00, 08:00 ... 22:00.",
                          {"slot_start": "Invalid slot"})
    start, end = ist_at(body.date, slot[0]), ist_at(body.date, slot[1])
    if end <= now_utc():
        raise bad_request("SLOT_PASSED", "This slot is over.")
    if body.date > today_ist() + timedelta(days=7):
        raise bad_request("TOO_FAR_AHEAD", "Seats can be booked up to 7 days ahead.")
    if db.scalar(select(SeatBooking.id).where(SeatBooking.student_id == user.id, SeatBooking.start_at == start,
                                              SeatBooking.cancelled.is_(False))):
        raise conflict("SEAT_SLOT_CONFLICT", "You already have a seat in this slot.")
    existing = db.scalar(select(SeatBooking).where(SeatBooking.seat_id == seat.id, SeatBooking.start_at == start))
    if existing and not existing.cancelled:
        raise conflict("SEAT_TAKEN", "This seat is already booked for this slot.")
    if existing:  # reuse a cancelled row (unique per seat+slot)
        existing.student_id, existing.cancelled, existing.date, existing.end_at = user.id, False, body.date, end
        b = existing
    else:
        b = SeatBooking(seat_id=seat.id, student_id=user.id, date=body.date, start_at=start, end_at=end)
        db.add(b)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("SEAT_TAKEN", "This seat is already booked for this slot.")
    return _seat_out(b)


@router.get("/seat-bookings", response_model=Page[SeatBookingOut])
def my_seat_bookings(date: Date | None = None, params: PageParams = Depends(page_params),
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(SeatBooking).where(SeatBooking.cancelled.is_(False)).order_by(SeatBooking.start_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(SeatBooking.student_id == user.id)
    elif not _is_lib_viewer(user):
        raise forbidden()
    if date:
        stmt = stmt.where(SeatBooking.date == date)
    return paginate(db, stmt, params, _seat_out)


@router.delete("/seat-bookings/{booking_id}", response_model=SeatBookingOut)
def cancel_seat(booking_id: int, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    b = db.get(SeatBooking, booking_id)
    if not b or b.student_id != user.id or b.cancelled:
        raise not_found("Seat booking")
    b.cancelled = True
    db.commit()
    return _seat_out(b)
