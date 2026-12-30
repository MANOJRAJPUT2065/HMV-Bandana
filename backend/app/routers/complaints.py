import uuid
from datetime import timedelta
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import (PageParams, ensure_hostel_access, get_current_user, page_params, paginate,
                                   require_roles)
from app.core.errors import bad_request, forbidden, not_found
from app.core.timeutil import now_utc
from app.models import Complaint, User
from app.models.enums import ComplaintCategory, ComplaintPriority, ComplaintStatus, Facility, Role
from app.schemas.common import Page
from app.schemas.complaints import ComplaintOut, ComplaintUpdate
from app.services.notify import notify, staff_of, wardens_of

router = APIRouter(tags=["Complaints"])

OVERDUE_HOURS = 48
REOPEN_HOURS = 48
OPEN_STATES = (ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS, ComplaintStatus.REOPENED)
TRANSITIONS = {
    ComplaintStatus.OPEN: {ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED, ComplaintStatus.CLOSED},
    ComplaintStatus.IN_PROGRESS: {ComplaintStatus.RESOLVED},
    ComplaintStatus.REOPENED: {ComplaintStatus.IN_PROGRESS, ComplaintStatus.RESOLVED},
    ComplaintStatus.RESOLVED: {ComplaintStatus.CLOSED},
    ComplaintStatus.CLOSED: set(),
}
_SIGNATURES = {"image/jpeg": (b"\xff\xd8\xff",), "image/png": (b"\x89PNG\r\n\x1a\n",)}


def is_overdue(c: Complaint) -> bool:
    return c.status in OPEN_STATES and now_utc() - c.created_at > timedelta(hours=OVERDUE_HOURS)


def _out(c: Complaint) -> ComplaintOut:
    return ComplaintOut(
        id=c.id, student=c.student, hostel_id=c.hostel_id, category=c.category, priority=c.priority,
        description=c.description, has_photo=bool(c.photo_path),
        photo_url=f"/api/v1/complaints/{c.id}/photo" if c.photo_path else None, status=c.status,
        assigned_to=c.assigned_to, assignee=c.assignee, note=c.note, is_overdue=is_overdue(c),
        resolved_at=c.resolved_at, updated_at=c.updated_at, created_at=c.created_at)


async def _save_photo(photo: UploadFile) -> str:
    data = await photo.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise bad_request("FILE_TOO_LARGE", "Photo must be 2 MB or smaller.", {"photo": "Max 2 MB"})
    sigs = _SIGNATURES.get((photo.content_type or "").lower())
    if not sigs or not any(data.startswith(s) for s in sigs):
        raise bad_request("INVALID_FILE_TYPE", "Photo must be a JPG or PNG image.", {"photo": "JPG or PNG only"})
    ext = ".png" if data.startswith(b"\x89PNG") else ".jpg"
    folder = Path(settings.upload_dir) / "complaints"
    folder.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}{ext}"
    (folder / name).write_bytes(data)
    return f"complaints/{name}"


@router.post("/complaints", response_model=ComplaintOut, status_code=201)
async def create_complaint(category: ComplaintCategory = Form(...), description: str = Form(..., min_length=5,
                                                                                            max_length=2000),
                           photo: UploadFile | None = File(None), user: User = Depends(require_roles(Role.STUDENT)),
                           db: Session = Depends(get_db)):
    path = await _save_photo(photo) if photo is not None and photo.filename else None
    priority = ComplaintPriority.HIGH if category in (ComplaintCategory.WATER, ComplaintCategory.SAFETY) \
        else ComplaintPriority.MEDIUM
    c = Complaint(student_id=user.id, hostel_id=user.hostel_id, category=category, priority=priority,
                  description=description, photo_path=path)
    db.add(c)
    db.flush()
    notify(db, wardens_of(db, user.hostel_id), "COMPLAINT_NEW", f"New {category.lower()} complaint ({priority})",
           description[:120], "complaint", c.id)
    db.commit()
    db.refresh(c)
    return _out(c)


def _scope(user: User, stmt):
    if user.role == Role.STUDENT:
        return stmt.where(Complaint.student_id == user.id)
    if user.role == Role.WARDEN:
        return stmt.where(Complaint.hostel_id == user.hostel_id)
    if user.role == Role.STAFF and user.facility == Facility.MAINTENANCE:
        return stmt.where(Complaint.assigned_to == user.id)
    if user.role == Role.CHIEF_WARDEN:
        return stmt
    raise forbidden()


@router.get("/complaints", response_model=Page[ComplaintOut])
def list_complaints(status: ComplaintStatus | None = None, category: ComplaintCategory | None = None,
                    hostel_id: int | None = None, overdue: bool | None = None,
                    params: PageParams = Depends(page_params), user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    stmt = _scope(user, select(Complaint).order_by(Complaint.created_at.desc()))
    if status:
        stmt = stmt.where(Complaint.status == status)
    if category:
        stmt = stmt.where(Complaint.category == category)
    if hostel_id and user.role == Role.CHIEF_WARDEN:
        stmt = stmt.where(Complaint.hostel_id == hostel_id)
    if overdue is not None:
        cutoff = now_utc() - timedelta(hours=OVERDUE_HOURS)
        cond = Complaint.status.in_(OPEN_STATES) & (Complaint.created_at < cutoff)
        stmt = stmt.where(cond if overdue else ~cond)
    return paginate(db, stmt, params, _out)


def _get_visible(db: Session, user: User, complaint_id: int) -> Complaint:
    c = db.get(Complaint, complaint_id)
    if not c:
        raise not_found("Complaint")
    ok = (user.role == Role.CHIEF_WARDEN or (user.role == Role.STUDENT and c.student_id == user.id)
          or (user.role == Role.WARDEN and c.hostel_id == user.hostel_id)
          or (user.role == Role.STAFF and user.facility == Facility.MAINTENANCE and c.assigned_to == user.id))
    if not ok:
        raise forbidden()
    return c


@router.get("/complaints/{complaint_id}", response_model=ComplaintOut)
def get_complaint(complaint_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _out(_get_visible(db, user, complaint_id))


@router.get("/complaints/{complaint_id}/photo", response_class=FileResponse)
def get_photo(complaint_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = _get_visible(db, user, complaint_id)
    if not c.photo_path:
        raise not_found("Photo")
    path = Path(settings.upload_dir) / c.photo_path
    if not path.exists():
        raise not_found("Photo")
    return FileResponse(path)


@router.patch("/complaints/{complaint_id}", response_model=ComplaintOut)
def update_complaint(complaint_id: int, body: ComplaintUpdate, user: User = Depends(get_current_user),
                     db: Session = Depends(get_db)):
    c = db.get(Complaint, complaint_id)
    if not c:
        raise not_found("Complaint")
    is_manager = user.role in (Role.WARDEN, Role.CHIEF_WARDEN)
    is_maint = user.role == Role.STAFF and user.facility == Facility.MAINTENANCE and c.assigned_to == user.id
    if is_manager:
        ensure_hostel_access(user, c.hostel_id)
    elif not is_maint:
        raise forbidden()
    if (body.assigned_to is not None or body.priority is not None) and not is_manager:
        raise forbidden("Only the warden can assign or change priority.")
    if body.assigned_to is not None:
        staff = db.get(User, body.assigned_to)
        if not staff or staff.role != Role.STAFF or staff.facility != Facility.MAINTENANCE:
            raise bad_request("INVALID_ASSIGNEE", "Assign to a maintenance staff member.")
        c.assigned_to = staff.id
        notify(db, [staff.id], "COMPLAINT_ASSIGNED", f"New job: {c.category.lower()}", c.description[:120],
               "complaint", c.id)
    if body.priority is not None:
        c.priority = body.priority
    if body.status is not None and body.status != c.status:
        if body.status not in TRANSITIONS[ComplaintStatus(c.status)]:
            raise bad_request("INVALID_TRANSITION", f"Cannot move a complaint from {c.status} to {body.status}.")
        if body.status == ComplaintStatus.CLOSED and not is_manager:
            raise forbidden("Only the warden can close a complaint.")
        c.status = body.status
        if body.status == ComplaintStatus.RESOLVED:
            c.resolved_at = now_utc()
        notify(db, [c.student_id], "COMPLAINT_STATUS", f"Complaint {body.status.replace('_', ' ').lower()}",
               body.note or "", "complaint", c.id)
    if body.note is not None:
        c.note = body.note
    c.updated_at = now_utc()
    db.commit()
    return _out(c)


@router.post("/complaints/{complaint_id}/reopen", response_model=ComplaintOut)
def reopen(complaint_id: int, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    c = db.get(Complaint, complaint_id)
    if not c or c.student_id != user.id:
        raise not_found("Complaint")
    if c.status != ComplaintStatus.RESOLVED:
        raise bad_request("INVALID_TRANSITION", "Only a resolved complaint can be reopened.")
    if not c.resolved_at or now_utc() - c.resolved_at > timedelta(hours=REOPEN_HOURS):
        raise bad_request("REOPEN_WINDOW_EXPIRED", "Complaints can only be reopened within 48 hours of resolution.")
    c.status, c.resolved_at, c.updated_at, c.overdue_notified = ComplaintStatus.REOPENED, None, now_utc(), False
    targets = wardens_of(db, c.hostel_id) + ([c.assigned_to] if c.assigned_to else [])
    notify(db, targets, "COMPLAINT_REOPENED", "Complaint reopened", c.description[:120], "complaint", c.id)
    db.commit()
    return _out(c)


def maintenance_staff(db: Session) -> list[int]:
    return staff_of(db, Facility.MAINTENANCE)
