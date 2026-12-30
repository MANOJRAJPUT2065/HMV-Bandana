import secrets

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, is_chief, page_params,
                                   paginate, require_roles)
from app.core.errors import AppError, bad_request, conflict, forbidden, not_found
from app.core.security import hash_password, validate_password_strength
from app.models import Guardian, Hostel, StudentProfile, User
from app.models.enums import Facility, Role
from app.schemas.common import Page, UserBrief
from app.schemas.students import (GuardianIn, RoomInfo, StudentCreate, StudentOut, StudentUpdate, UserAdminOut,
                                  UserCreate, UserUpdate)
from app.services.audit import audit
from app.services.rooms import active_allocation

router = APIRouter(tags=["Students & users"])


def temp_password() -> str:
    return f"Hmv@{secrets.randbelow(9000) + 1000}{secrets.token_hex(2)}"


def can_see_private(viewer: User, student: User) -> bool:
    if viewer.id == student.id or viewer.role == Role.CHIEF_WARDEN:
        return True
    return viewer.role == Role.WARDEN and viewer.hostel_id == student.hostel_id


def student_out(db: Session, viewer: User, s: User) -> StudentOut:
    p = s.profile
    out = StudentOut(id=s.id, email=s.email, roll_no=s.roll_no, full_name=s.full_name, hostel_id=s.hostel_id,
                     hostel_name=s.hostel_name, is_active=s.is_active)
    if p:
        out.course, out.year, out.blood_group = p.course, p.year, p.blood_group
    private = can_see_private(viewer, s)
    if private and p:
        out.phone, out.home_address, out.medical_notes = p.phone, p.home_address, p.medical_notes
        out.guardians = p.guardians
        alloc = active_allocation(db, s.id)
        if alloc:
            out.room = RoomInfo(allocation_id=alloc.id, bed_id=alloc.bed_id, bed_label=alloc.bed.label,
                                room_id=alloc.bed.room_id, room_number=alloc.bed.room.number,
                                floor=alloc.bed.room.floor)
    elif viewer.role == Role.STAFF and viewer.facility == Facility.MEDICAL and p:
        out.medical_notes = p.medical_notes
    return out


def _set_guardians(profile: StudentProfile, guardians: list[GuardianIn], approved_default: bool) -> None:
    if len(guardians) > 2:
        raise bad_request("TOO_MANY_GUARDIANS", "A student can have at most 2 guardians.")
    profile.guardians.clear()
    for g in guardians:
        approved = approved_default if g.approved is None else (g.approved and approved_default)
        profile.guardians.append(Guardian(name=g.name, relation=g.relation, phone=g.phone, approved=approved))


def _check_unique(db: Session, email: str, roll_no: str | None) -> None:
    if db.scalar(select(User.id).where(func.lower(User.email) == email.lower())):
        raise conflict("EMAIL_EXISTS", "An account with this email already exists.")
    if roll_no and db.scalar(select(User.id).where(User.roll_no == roll_no)):
        raise conflict("ROLL_NO_EXISTS", "An account with this roll number already exists.")


@router.get("/students", response_model=Page[StudentOut])
def list_students(hostel_id: int | None = None, q: str | None = None, params: PageParams = Depends(page_params),
                  user: User = Depends(require_roles(Role.WARDEN, Role.CHIEF_WARDEN)), db: Session = Depends(get_db)):
    if user.role == Role.WARDEN:
        if hostel_id is not None and hostel_id != user.hostel_id:
            raise forbidden("You can only access your own hostel.", code="FORBIDDEN_HOSTEL")
        hostel_id = user.hostel_id
    stmt = select(User).where(User.role == Role.STUDENT).order_by(User.roll_no)
    if hostel_id is not None:
        stmt = stmt.where(User.hostel_id == hostel_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(like), func.lower(User.roll_no).like(like),
                              func.lower(User.email).like(like)))
    return paginate(db, stmt, params, lambda s: student_out(db, user, s))


@router.post("/students", response_model=StudentOut, status_code=201)
def create_student(body: StudentCreate, user: User = Depends(require_roles(Role.WARDEN, Role.CHIEF_WARDEN)),
                   db: Session = Depends(get_db)):
    hostel_id = body.hostel_id if is_chief(user) else user.hostel_id
    if user.role == Role.WARDEN and body.hostel_id not in (None, user.hostel_id):
        raise forbidden("You can only add students to your own hostel.", code="FORBIDDEN_HOSTEL")
    if not hostel_id or not db.get(Hostel, hostel_id):
        raise bad_request("HOSTEL_REQUIRED", "Choose a valid hostel.", {"hostel_id": "Required"})
    _check_unique(db, body.email, body.roll_no)
    password = body.password or temp_password()
    if body.password:
        validate_password_strength(body.password)
    s = User(email=body.email.lower(), roll_no=body.roll_no, full_name=body.full_name, role=Role.STUDENT,
             hostel_id=hostel_id, password_hash=hash_password(password), must_change_password=True)
    s.profile = StudentProfile(course=body.course, year=body.year, phone=body.phone, blood_group=body.blood_group,
                               home_address=body.home_address, medical_notes=body.medical_notes)
    _set_guardians(s.profile, body.guardians, approved_default=True)
    db.add(s)
    db.flush()
    audit(db, user.id, "STUDENT_CREATED", "user", s.id, hostel_id=hostel_id)
    db.commit()
    out = student_out(db, user, s)
    out.temporary_password = None if body.password else password
    return out


def _get_student(db: Session, student_id: int) -> User:
    s = db.get(User, student_id)
    if not s or s.role != Role.STUDENT:
        raise not_found("Student")
    return s


@router.get("/students/lookup", response_model=UserBrief)
def lookup_student(roll_no: str = Query(min_length=2),
                   user: User = Depends(require_roles(Role.STAFF, Role.WARDEN, Role.CHIEF_WARDEN)),
                   db: Session = Depends(get_db)):
    """Find a student by roll number (public fields only). For library issue desks and wardens."""
    if user.role == Role.STAFF and user.facility != Facility.LIBRARY:
        raise forbidden()
    s = db.scalar(select(User).where(User.role == Role.STUDENT, func.lower(User.roll_no) == roll_no.strip().lower()))
    if not s:
        raise not_found("Student")
    if user.role == Role.WARDEN:
        ensure_hostel_access(user, s.hostel_id)
    return s


@router.get("/staff", response_model=list[UserBrief])
def list_staff(facility: Facility, user: User = Depends(require_roles(Role.WARDEN, Role.CHIEF_WARDEN)),
               db: Session = Depends(get_db)):
    """Active staff of one facility (e.g. MAINTENANCE to assign complaints). Names only."""
    return db.scalars(select(User).where(User.role == Role.STAFF, User.facility == facility,
                                         User.is_active.is_(True)).order_by(User.full_name)).all()


@router.get("/students/{student_id}", response_model=StudentOut)
def get_student(student_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    s = _get_student(db, student_id)
    if user.role == Role.STUDENT and user.id != s.id:
        raise forbidden("You can only see your own profile.")
    if user.role == Role.WARDEN:
        ensure_hostel_access(user, s.hostel_id)
    if user.role == Role.GUARD or (user.role == Role.STAFF and user.facility != Facility.MEDICAL):
        raise forbidden()
    return student_out(db, user, s)


@router.patch("/students/{student_id}", response_model=StudentOut)
def update_student(student_id: int, body: StudentUpdate, user: User = Depends(get_current_user),
                   db: Session = Depends(get_db)):
    s = _get_student(db, student_id)
    is_self = user.id == s.id
    if user.role == Role.WARDEN:
        ensure_hostel_access(user, s.hostel_id)
    elif not (is_self or is_chief(user)):
        raise forbidden()
    data = body.model_dump(exclude_unset=True)
    if is_self and user.role == Role.STUDENT:
        blocked = {"full_name", "course", "year", "is_active"} & data.keys()
        if blocked:
            raise forbidden(f"Ask your warden to change: {', '.join(sorted(blocked))}.")
    p = s.profile or StudentProfile(user_id=s.id)
    s.profile = p
    for key in ("course", "phone", "blood_group", "home_address", "medical_notes"):
        if key in data:
            setattr(p, key, data[key] or "")  # null clears the field (columns are NOT NULL)
    if data.get("year") is not None:
        p.year = data["year"]
    if data.get("full_name"):
        s.full_name = data["full_name"]
    if data.get("is_active") is not None:
        s.is_active = data["is_active"]
    if body.guardians is not None:
        # guardians added by the student wait for warden approval
        _set_guardians(p, body.guardians, approved_default=not (user.role == Role.STUDENT))
    db.commit()
    return student_out(db, user, s)


# ---------------- users (chief warden) ----------------
chief_only = require_roles(Role.CHIEF_WARDEN)


def _validate_role_scope(role: str, hostel_id: int | None, facility: str | None) -> None:
    if role in (Role.WARDEN, Role.GUARD, Role.STUDENT) and not hostel_id:
        raise bad_request("HOSTEL_REQUIRED", "Wardens, guards and students need a hostel.", {"hostel_id": "Required"})
    if role == Role.STAFF and not facility:
        raise bad_request("FACILITY_REQUIRED", "Staff need a facility.", {"facility": "Required"})


@router.get("/users", response_model=Page[UserAdminOut])
def list_users(role: Role | None = None, hostel_id: int | None = None, q: str | None = None,
               params: PageParams = Depends(page_params), _: User = Depends(chief_only), db: Session = Depends(get_db)):
    stmt = select(User).order_by(User.role, User.email)
    if role:
        stmt = stmt.where(User.role == role)
    if hostel_id:
        stmt = stmt.where(User.hostel_id == hostel_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(User.full_name).like(like), func.lower(User.email).like(like)))
    return paginate(db, stmt, params)


@router.post("/users", response_model=UserAdminOut, status_code=201)
def create_user(body: UserCreate, user: User = Depends(chief_only), db: Session = Depends(get_db)):
    _validate_role_scope(body.role, body.hostel_id, body.facility)
    _check_unique(db, body.email, body.roll_no)
    password = body.password or temp_password()
    if body.password:
        validate_password_strength(body.password)
    u = User(email=body.email.lower(), full_name=body.full_name, role=body.role, roll_no=body.roll_no,
             hostel_id=body.hostel_id if body.role != Role.STAFF and body.role != Role.CHIEF_WARDEN else None,
             facility=body.facility if body.role == Role.STAFF else None,
             password_hash=hash_password(password), must_change_password=True)
    if body.role == Role.STUDENT:
        u.profile = StudentProfile()
    db.add(u)
    db.flush()
    audit(db, user.id, "ROLE_ASSIGNED", "user", u.id, role=body.role, hostel_id=u.hostel_id, facility=u.facility)
    db.commit()
    out = UserAdminOut.model_validate(u)
    out.temporary_password = None if body.password else password
    return out


@router.patch("/users/{user_id}", response_model=UserAdminOut)
def update_user(user_id: int, body: UserUpdate, user: User = Depends(chief_only), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise not_found("User")
    data = body.model_dump(exclude_unset=True)
    before = {"role": u.role, "hostel_id": u.hostel_id, "facility": u.facility, "is_active": u.is_active}
    for k, v in data.items():
        setattr(u, k, v)
    if u.id == user.id and (u.role != Role.CHIEF_WARDEN or not u.is_active):
        raise bad_request("CANNOT_DEMOTE_SELF", "You cannot remove your own chief warden access.")
    _validate_role_scope(u.role, u.hostel_id, u.facility)
    if u.role == Role.STAFF:
        u.hostel_id = None
    else:
        u.facility = None
    after = {"role": u.role, "hostel_id": u.hostel_id, "facility": u.facility, "is_active": u.is_active}
    if before != after:
        audit(db, user.id, "ROLE_CHANGED", "user", u.id, before=before, after=after)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise conflict("CONFLICT", "Could not update user.")
    return u


@router.post("/users/{user_id}/reset-password", response_model=UserAdminOut)
def reset_password(user_id: int, user: User = Depends(chief_only), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise not_found("User")
    password = temp_password()
    u.password_hash = hash_password(password)
    u.must_change_password = True
    u.locked_until = None
    u.failed_login_attempts = 0
    audit(db, user.id, "PASSWORD_RESET", "user", u.id)
    db.commit()
    out = UserAdminOut.model_validate(u)
    out.temporary_password = password
    return out
