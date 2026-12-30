from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import PageParams, page_params, paginate, require_roles
from app.core.errors import not_found
from app.models import ConfidentialReport, User
from app.models.enums import ReportStatus, Role
from app.schemas.common import Page
from app.schemas.safety import ReportIn, ReportOut, ReportReceipt, ReportUpdate
from app.services.audit import audit
from app.services.notify import chiefs, notify

router = APIRouter(tags=["Confidential reports"])
chief_only = require_roles(Role.CHIEF_WARDEN)


@router.post("/reports", response_model=ReportReceipt, status_code=201)
def create_report(body: ReportIn, user: User = Depends(require_roles(Role.STUDENT)), db: Session = Depends(get_db)):
    r = ConfidentialReport(category=body.category, description=body.description, anonymous=body.anonymous,
                           student_id=None if body.anonymous else user.id,
                           hostel_id=None if body.anonymous else user.hostel_id)
    db.add(r)
    db.flush()
    # anonymous reports keep no link to the student, not even in the audit log
    audit(db, None if body.anonymous else user.id, "CONFIDENTIAL_REPORT_CREATED", "report", r.id,
          category=body.category, anonymous=body.anonymous)
    notify(db, chiefs(db), "CONFIDENTIAL_REPORT", "New confidential report", f"Category: {body.category}",
           "report", r.id)
    db.commit()
    return ReportReceipt(id=r.id, category=r.category, anonymous=r.anonymous, status=r.status, created_at=r.created_at)


@router.get("/reports", response_model=Page[ReportOut])
def list_reports(status: ReportStatus | None = None, params: PageParams = Depends(page_params),
                 _: User = Depends(chief_only), db: Session = Depends(get_db)):
    stmt = select(ConfidentialReport).order_by(ConfidentialReport.created_at.desc())
    if status:
        stmt = stmt.where(ConfidentialReport.status == status)
    return paginate(db, stmt, params)


@router.patch("/reports/{report_id}", response_model=ReportOut)
def update_report(report_id: int, body: ReportUpdate, user: User = Depends(chief_only), db: Session = Depends(get_db)):
    r = db.get(ConfidentialReport, report_id)
    if not r:
        raise not_found("Report")
    r.status = body.status
    if body.note is not None:
        r.chief_note = body.note
    audit(db, user.id, "CONFIDENTIAL_REPORT_UPDATED", "report", r.id, status=body.status)
    db.commit()
    return r
