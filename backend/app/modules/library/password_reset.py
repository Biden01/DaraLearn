"""«Забыли пароль?» для учителей DaraUstaz: заявка по ИИН с PDF удостоверения, решение принимает модератор.

Автоматического одобрения нет: иначе чужой ИИН + любой PDF = угон аккаунта. Документ лежит в
uploads/identity_documents/ (nginx отдаёт там 404), скачать его может только модератор через API.
"""
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import hash_password
from app.modules.leads.router import client_ip
from app.modules.library.billing import moderator
from app.modules.library.deps import data_dir
from app.modules.library.models import PasswordResetRequest
from app.modules.school.auth import check_login_rate
from app.modules.school.kz import iin_checksum_ok
from app.modules.school.models import User
from app.modules.school.router import audit

router = APIRouter(tags=["library"])

REVIEW_MINUTES = 30  # срок проверки — только для подсветки просроченных в админке
MAX_PDF = 10 * 1024 * 1024


@router.post("/auth/reset-password/request", status_code=status.HTTP_201_CREATED)
def request_reset(request: Request, iin: str = Form(..., min_length=12, max_length=12),
                  document: UploadFile = File(...), db: Session = Depends(get_db)) -> dict:
    check_login_rate(client_ip(request))
    if not iin.isdigit() or not iin_checksum_ok(iin):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_iin")
    user = db.scalar(select(User).where(User.iin == iin))
    if not user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    data = document.file.read(MAX_PDF + 1)
    if len(data) > MAX_PDF:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "file_too_large")
    if not data.startswith(b"%PDF"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "pdf_only")
    rel = f"uploads/identity_documents/{iin}_{uuid.uuid4().hex}.pdf"
    dest = data_dir() / rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    now = datetime.now(timezone.utc)
    r = PasswordResetRequest(token=uuid.uuid4().hex, user_id=user.id, iin=iin, document_path=rel, status="pending",
                             approve_at=now + timedelta(minutes=REVIEW_MINUTES), created_at=now)
    db.add(r)
    db.commit()
    return {"token": r.token, "status": r.status}


def _by_token(db: Session, token: str) -> PasswordResetRequest:
    r = db.scalar(select(PasswordResetRequest).where(PasswordResetRequest.token == token))
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return r


@router.get("/auth/reset-password/{token}")
def reset_status(token: str, request: Request, db: Session = Depends(get_db)) -> dict:
    """Статус для страницы ожидания: pending | approved | rejected | completed."""
    return {"status": _by_token(db, token).status}


@router.post("/auth/reset-password/{token}")
def reset_confirm(token: str, body: dict, request: Request, db: Session = Depends(get_db)) -> dict:
    check_login_rate(client_ip(request))
    r = _by_token(db, token)
    if r.status != "approved":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, r.status)
    pw = str(body.get("password") or "")
    if len(pw) < 8 or not (re.search(r"[A-Z]", pw) and re.search(r"[a-z]", pw) and re.search(r"\d", pw)):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "weak_password")
    user = db.get(User, r.user_id)
    user.password_hash = hash_password(pw)
    user.must_change_password = False
    r.status, r.used_at = "completed", datetime.now(timezone.utc)
    db.commit()
    return {"status": "completed"}


# ---------- модератор

def _out(r: PasswordResetRequest, u: User | None) -> dict:
    return {"id": r.id, "status": r.status, "iin": r.iin, "created_at": r.created_at.isoformat(),
            "overdue": r.status == "pending" and r.approve_at < datetime.now(timezone.utc),
            "user": {"id": u.id, "name": u.name, "phone": u.phone} if u else None}


@router.get("/library/admin/password-resets")
def admin_list(status_: str | None = Query("pending", alias="status"), user: User = Depends(moderator),
               db: Session = Depends(get_db)) -> list[dict]:
    stmt = select(PasswordResetRequest, User).outerjoin(User, User.id == PasswordResetRequest.user_id)
    if status_:
        stmt = stmt.where(PasswordResetRequest.status == status_)
    return [_out(r, u) for r, u in db.execute(stmt.order_by(PasswordResetRequest.id.desc()).limit(200))]


def _req(db: Session, rid: int) -> PasswordResetRequest:
    r = db.get(PasswordResetRequest, rid)
    if not r:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return r


@router.get("/library/admin/password-resets/{rid}/document")
def admin_document(rid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> FileResponse:
    r = _req(db, rid)
    path = data_dir() / r.document_path
    if ".." in r.document_path or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    audit(db, user, "password_reset.document", "password_reset", r.id)
    db.commit()
    return FileResponse(path, media_type="application/pdf", headers={"Cache-Control": "no-store"})


@router.post("/library/admin/password-resets/{rid}/{decision}")
def admin_decide(rid: int, decision: str, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    if decision not in ("approve", "reject"):
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    r = _req(db, rid)
    if r.status != "pending":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, r.status)
    r.status = "approved" if decision == "approve" else "rejected"
    if decision == "approve":
        r.approved_at = datetime.now(timezone.utc)
    audit(db, user, f"password_reset.{decision}", "password_reset", r.id, user_id=r.user_id, iin=r.iin)
    db.commit()
    return _out(r, db.get(User, r.user_id))
