from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles)
from app.core.errors import bad_request, conflict, forbidden, not_found
from app.core.timeutil import now_utc
from app.models import Allocation, Bed, Hostel, Room, RoomChangeRequest, User
from app.models.enums import RequestDecision, RequestStatus, Role
from app.schemas.common import Page, UserBrief
from app.schemas.rooms import (AllocationIn, AllocationOut, BedOut, HostelOut, RoomChangeDecision, RoomChangeIn,
                               RoomChangeOut, RoomOut, TransferIn)
from app.services.audit import audit
from app.services.notify import notify, wardens_of
from app.services.rooms import active_allocation

router = APIRouter(tags=["Hostels & rooms"])
managers = require_roles(Role.WARDEN, Role.CHIEF_WARDEN)


def _occupancy(db: Session, hostel_id: int) -> tuple[int, int]:
    total = db.scalar(select(func.count(Bed.id)).join(Room).where(Room.hostel_id == hostel_id)) or 0
    occ = db.scalar(select(func.count(Allocation.id)).join(Bed).join(Room)
                    .where(Room.hostel_id == hostel_id, Allocation.active.is_(True))) or 0
    return total, occ


@router.get("/hostels", response_model=list[HostelOut])
def list_hostels(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    out = []
    for h in db.scalars(select(Hostel).order_by(Hostel.id)):
        total, occ = _occupancy(db, h.id)
        out.append(HostelOut(id=h.id, name=h.name, curfew_time=h.curfew_time, floors=h.floors,
                             total_beds=total, occupied_beds=occ))
    return out


def _room_out(db: Session, room: Room, active: dict[int, Allocation]) -> RoomOut:
    beds = []
    for b in room.beds:
        a = active.get(b.id)
        beds.append(BedOut(id=b.id, label=b.label, occupied=a is not None, allocation_id=a.id if a else None,
                           student=UserBrief.model_validate(a.student) if a else None))
    occ = sum(1 for b in beds if b.occupied)
    return RoomOut(id=room.id, hostel_id=room.hostel_id, floor=room.floor, number=room.number,
                   capacity=room.capacity, occupied=occ, available=room.capacity - occ, beds=beds)


@router.get("/hostels/{hostel_id}/rooms", response_model=list[RoomOut])
def list_rooms(hostel_id: int, floor: int | None = None, available: bool | None = None,
               user: User = Depends(managers), db: Session = Depends(get_db)):
    if not db.get(Hostel, hostel_id):
        raise not_found("Hostel")
    ensure_hostel_access(user, hostel_id)
    stmt = select(Room).where(Room.hostel_id == hostel_id).order_by(Room.floor, Room.number)
    if floor is not None:
        stmt = stmt.where(Room.floor == floor)
    active = {a.bed_id: a for a in db.scalars(
        select(Allocation).join(Bed).join(Room).where(Room.hostel_id == hostel_id, Allocation.active.is_(True)))}
    rooms = [_room_out(db, r, active) for r in db.scalars(stmt)]
    if available is True:
        rooms = [r for r in rooms if r.available > 0]
    elif available is False:
        rooms = [r for r in rooms if r.available == 0]
    return rooms


def _alloc_out(a: Allocation) -> AllocationOut:
    return AllocationOut(id=a.id, student=UserBrief.model_validate(a.student), bed_id=a.bed_id, bed_label=a.bed.label,
                         room_id=a.bed.room_id, room_number=a.bed.room.number, floor=a.bed.room.floor,
                         hostel_id=a.bed.room.hostel_id, active=a.active, start_at=a.start_at, end_at=a.end_at,
                         end_reason=a.end_reason)


def _check_bed(db: Session, bed_id: int, student: User, actor: User) -> Bed:
    bed = db.get(Bed, bed_id)
    if not bed:
        raise not_found("Bed")
    ensure_hostel_access(actor, bed.room.hostel_id)
    if bed.room.hostel_id != student.hostel_id:
        raise bad_request("WRONG_HOSTEL", "The bed must be in the student's own hostel.")
    occupied = db.scalar(select(func.count(Allocation.id)).join(Bed)
                         .where(Bed.room_id == bed.room_id, Allocation.active.is_(True))) or 0
    if occupied >= bed.room.capacity:
        raise conflict("ROOM_FULL", f"Room {bed.room.number} is full.")
    if db.scalar(select(Allocation.id).where(Allocation.bed_id == bed_id, Allocation.active.is_(True))):
        raise conflict("BED_OCCUPIED", "This bed is already allotted.")
    return bed


def _get_student(db: Session, student_id: int) -> User:
    s = db.get(User, student_id)
    if not s or s.role != Role.STUDENT:
        raise not_found("Student")
    return s


def _commit_alloc(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:  # database unique constraint caught a race
        db.rollback()
        raise conflict("BED_OCCUPIED", "This bed or student already has an active allotment.")


@router.get("/allocations", response_model=Page[AllocationOut])
def list_allocations(student_id: int | None = None, hostel_id: int | None = None, active: bool | None = None,
                     params: PageParams = Depends(page_params), user: User = Depends(managers),
                     db: Session = Depends(get_db)):
    if user.role == Role.WARDEN:
        hostel_id = user.hostel_id
    stmt = select(Allocation).join(Bed).join(Room).order_by(Allocation.start_at.desc())
    if hostel_id:
        stmt = stmt.where(Room.hostel_id == hostel_id)
    if student_id:
        stmt = stmt.where(Allocation.student_id == student_id)
    if active is not None:
        stmt = stmt.where(Allocation.active.is_(active))
    return paginate(db, stmt, params, _alloc_out)


@router.post("/allocations", response_model=AllocationOut, status_code=201)
def allot(body: AllocationIn, user: User = Depends(managers), db: Session = Depends(get_db)):
    student = _get_student(db, body.student_id)
    ensure_hostel_access(user, student.hostel_id)
    if active_allocation(db, student.id):
        raise conflict("STUDENT_ALREADY_ALLOTTED", "This student already has a bed. Use transfer instead.")
    _check_bed(db, body.bed_id, student, user)
    a = Allocation(student_id=student.id, bed_id=body.bed_id, start_at=now_utc(), allotted_by=user.id)
    db.add(a)
    db.flush()
    audit(db, user.id, "ALLOCATION_CREATED", "allocation", a.id, student_id=student.id, bed_id=body.bed_id)
    notify(db, [student.id], "ROOM_ALLOTTED", "Room allotted", f"You have been allotted room {a.bed.room.number}.",
           "allocation", a.id)
    _commit_alloc(db)
    return _alloc_out(a)


def _end(a: Allocation, reason: str) -> None:
    a.active = False
    a.end_at = now_utc()
    a.end_reason = reason


@router.delete("/allocations/{allocation_id}", response_model=AllocationOut)
def vacate(allocation_id: int, user: User = Depends(managers), db: Session = Depends(get_db)):
    a = db.get(Allocation, allocation_id)
    if not a:
        raise not_found("Allocation")
    ensure_hostel_access(user, a.bed.room.hostel_id)
    if not a.active:
        raise bad_request("ALREADY_VACATED", "This allotment has already ended.")
    _end(a, "VACATED")
    audit(db, user.id, "ALLOCATION_VACATED", "allocation", a.id, student_id=a.student_id, bed_id=a.bed_id)
    notify(db, [a.student_id], "ROOM_VACATED", "Room vacated", "Your bed has been vacated.", "allocation", a.id)
    db.commit()
    return _alloc_out(a)


def _transfer(db: Session, a: Allocation, bed_id: int, actor: User) -> Allocation:
    if a.bed_id == bed_id:
        raise bad_request("SAME_BED", "The student is already in this bed.")
    student = a.student
    _check_bed(db, bed_id, student, actor)
    _end(a, "TRANSFERRED")
    db.flush()
    new = Allocation(student_id=student.id, bed_id=bed_id, start_at=now_utc(), allotted_by=actor.id)
    db.add(new)
    db.flush()
    audit(db, actor.id, "ALLOCATION_TRANSFERRED", "allocation", new.id, student_id=student.id,
          from_bed_id=a.bed_id, to_bed_id=bed_id)
    notify(db, [student.id], "ROOM_TRANSFERRED", "Room changed", f"You have moved to room {new.bed.room.number}.",
           "allocation", new.id)
    return new


@router.post("/allocations/{allocation_id}/transfer", response_model=AllocationOut)
def transfer(allocation_id: int, body: TransferIn, user: User = Depends(managers), db: Session = Depends(get_db)):
    a = db.get(Allocation, allocation_id)
    if not a or not a.active:
        raise not_found("Active allocation")
    ensure_hostel_access(user, a.bed.room.hostel_id)
    new = _transfer(db, a, body.bed_id, user)
    _commit_alloc(db)
    return _alloc_out(new)


# ---------------- room change requests ----------------
@router.post("/room-change-requests", response_model=RoomChangeOut, status_code=201)
def request_change(body: RoomChangeIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    if not active_allocation(db, user.id):
        raise bad_request("NO_ROOM", "You do not have a room yet.")
    if db.scalar(select(RoomChangeRequest.id).where(RoomChangeRequest.student_id == user.id,
                                                    RoomChangeRequest.status == RequestStatus.PENDING)):
        raise conflict("REQUEST_PENDING", "You already have a pending room change request.")
    r = RoomChangeRequest(student_id=user.id, hostel_id=user.hostel_id, reason=body.reason,
                          preferred_room=body.preferred_room)
    db.add(r)
    db.flush()
    notify(db, wardens_of(db, user.hostel_id), "ROOM_CHANGE_REQUESTED", "Room change request",
           f"{user.full_name} asked for a room change.", "room_change_request", r.id)
    db.commit()
    return r


@router.get("/room-change-requests", response_model=Page[RoomChangeOut])
def list_changes(status: RequestStatus | None = None, params: PageParams = Depends(page_params),
                 user: User = Depends(require_roles(Role.STUDENT, Role.WARDEN, Role.CHIEF_WARDEN)),
                 db: Session = Depends(get_db)):
    stmt = select(RoomChangeRequest).order_by(RoomChangeRequest.created_at.desc())
    if user.role == Role.STUDENT:
        stmt = stmt.where(RoomChangeRequest.student_id == user.id)
    elif user.role == Role.WARDEN:
        stmt = stmt.where(RoomChangeRequest.hostel_id == user.hostel_id)
    if status:
        stmt = stmt.where(RoomChangeRequest.status == status)
    return paginate(db, stmt, params)


@router.patch("/room-change-requests/{request_id}", response_model=RoomChangeOut)
def decide_change(request_id: int, body: RoomChangeDecision, user: User = Depends(managers),
                  db: Session = Depends(get_db)):
    r = db.get(RoomChangeRequest, request_id)
    if not r:
        raise not_found("Room change request")
    ensure_hostel_access(user, r.hostel_id)
    if r.status != RequestStatus.PENDING:
        raise bad_request("ALREADY_DECIDED", "This request has already been decided.")
    if body.decision == RequestDecision.APPROVE:
        if not body.bed_id:
            raise bad_request("BED_REQUIRED", "Choose the new bed to approve.", {"bed_id": "Required"})
        a = active_allocation(db, r.student_id)
        if not a:
            raise bad_request("NO_ROOM", "The student has no active bed.")
        _transfer(db, a, body.bed_id, user)
        r.status, r.new_bed_id = RequestStatus.APPROVED, body.bed_id
    else:
        r.status = RequestStatus.REJECTED
    r.decided_by, r.decided_at, r.decision_note = user.id, now_utc(), body.note
    audit(db, user.id, f"ROOM_CHANGE_{r.status}", "room_change_request", r.id, note=body.note)
    notify(db, [r.student_id], "ROOM_CHANGE_DECIDED", f"Room change {r.status.lower()}", body.note or "",
           "room_change_request", r.id)
    _commit_alloc(db)
    return r
