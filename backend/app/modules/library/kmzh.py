"""ҚМЖ (краткосрочные планы): таблица по предмету, классу и четверти, свои планы, файлы-приложения."""
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.library import access
from app.modules.library.deps import can_edit, ensure_edit, file_url, remove_file, save_upload, teacher
from app.modules.library.models import LibSubject, Qmj, QmjFile
from app.modules.library.subject_codes import library_codes, qmj_codes_for
from app.modules.school.models import User

router = APIRouter(prefix="/library/kmzh", tags=["library"])


def _brief(q: Qmj, authors: dict[int, str]) -> dict:
    return {"id": q.id, "title": q.title, "grade": q.grade, "quarter": q.quarter, "code": q.code,
            "hour": q.hour, "order": q.order, "files": len(q.files) + (1 if q.file else 0),
            "author": authors.get(q.author_id) if q.author_id else None, "author_id": q.author_id}


def _authors(db: Session, plans: list[Qmj]) -> dict[int, str]:
    ids = {q.author_id for q in plans if q.author_id}
    return dict(db.execute(select(User.id, User.name).where(User.id.in_(ids))).all()) if ids else {}


@router.get("")
def plans(subject: str | None = Query(None, max_length=50, description="slug предмета платформы"),
          grade: int | None = Query(None, ge=0, le=12), quarter: int | None = Query(None, ge=1, le=4),
          q: str | None = Query(None, max_length=120), mine: bool = False,
          skip: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=200),
          user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    cond = []
    if subject:
        cond.append(Qmj.code.in_(qmj_codes_for(db, subject)))
    if grade is not None:
        cond.append(Qmj.grade == grade)
    if quarter is not None:
        cond.append(Qmj.quarter == quarter)
    if q and q.strip():
        cond.append(Qmj.title.ilike(f"%{q.strip()}%"))
    if mine:
        cond.append(Qmj.author_id == user.id)
    total = db.scalar(select(func.count()).select_from(Qmj).where(*cond))
    rows = list(db.scalars(select(Qmj).where(*cond)
                           .order_by(Qmj.quarter.nulls_last(), Qmj.order, Qmj.id).offset(skip).limit(limit)))
    authors = _authors(db, rows)
    return {"total": total, "items": [_brief(p, authors) for p in rows]}


def _get(db: Session, plan_id: int) -> Qmj:
    p = db.get(Qmj, plan_id)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return p


def _detail(db: Session, p: Qmj, user: User) -> dict:
    files = [{"id": f.id, "url": file_url(f.file), "size": f.file_size, "type": f.file_type} for f in p.files]
    if p.file:
        files.insert(0, {"id": None, "url": file_url(p.file), "size": None, "type": p.file.rsplit(".", 1)[-1].upper()})
    return {**_brief(p, _authors(db, [p])), "text": p.text, "file_list": files,
            "can_edit": can_edit(user, p.author_id)}


@router.get("/{plan_id}")
def plan(plan_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    p = _get(db, plan_id)
    out = _detail(db, p, user)
    out["access"] = access.open_material(db, user, "qmj", p.id, owner_id=p.author_id)
    return out


class PlanIn(BaseModel):
    title: str = Field(min_length=2, max_length=2000)
    text: str | None = Field(None, max_length=20000)
    subject: str | None = Field(None, max_length=50)  # slug предмета платформы
    grade: int | None = Field(None, ge=0, le=12)
    quarter: int | None = Field(None, ge=1, le=4)
    hour: int = Field(1, ge=1, le=10)
    order: int = Field(0, ge=0, le=1000)


class PlanPatch(BaseModel):
    title: str | None = Field(None, min_length=2, max_length=2000)
    text: str | None = Field(None, max_length=20000)
    grade: int | None = Field(None, ge=0, le=12)
    quarter: int | None = Field(None, ge=1, le=4)
    hour: int | None = Field(None, ge=1, le=10)
    order: int | None = Field(None, ge=0, le=1000)


def _code(db: Session, slug: str | None) -> tuple[str | None, list[LibSubject]]:
    """Код ҚМЖ = код предмета библиотеки для этого slug (как писал прежний сервис)."""
    if not slug:
        return None, []
    codes = library_codes(db, slug)
    subs = list(db.scalars(select(LibSubject).where(LibSubject.code.in_(codes)))) if codes else []
    return (codes[0] if codes else slug), subs


@router.post("", status_code=status.HTTP_201_CREATED)
def create(body: PlanIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    code, subs = _code(db, body.subject)
    p = Qmj(title=body.title.strip(), text=body.text, code=code, grade=body.grade, quarter=body.quarter,
            hour=body.hour, order=body.order, author_id=user.id)
    p.subjects = subs
    db.add(p)
    db.commit()
    return _detail(db, p, user)


@router.patch("/{plan_id}")
def update(plan_id: int, body: PlanPatch, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    p = _get(db, plan_id)
    ensure_edit(user, p.author_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v.strip() if isinstance(v, str) and k == "title" else v)
    db.commit()
    return _detail(db, p, user)


@router.delete("/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove(plan_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    p = _get(db, plan_id)
    ensure_edit(user, p.author_id)
    paths = [f.file for f in p.files] + [p.file]
    db.delete(p)
    db.commit()
    for path in paths:
        remove_file(path)


@router.post("/{plan_id}/files", status_code=status.HTTP_201_CREATED)
def add_file(plan_id: int, file: UploadFile = File(...), user: User = Depends(teacher),
             db: Session = Depends(get_db)) -> dict:
    p = _get(db, plan_id)
    ensure_edit(user, p.author_id)
    if len(p.files) >= 10:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "too_many_files")
    rel, size, ext = save_upload(file, "documents")
    f = QmjFile(qmj_id=p.id, file=rel, file_size=size, file_type=ext[:10], uploaded_by_id=user.id)
    db.add(f)
    db.commit()
    return {"id": f.id, "url": file_url(f.file), "size": f.file_size, "type": f.file_type}


@router.delete("/files/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(file_id: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    f = db.get(QmjFile, file_id)
    if not f:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    ensure_edit(user, _get(db, f.qmj_id).author_id)
    path = f.file
    db.delete(f)
    db.commit()
    remove_file(path)
