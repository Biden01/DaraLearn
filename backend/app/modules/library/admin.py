"""Админка библиотеки (для админки платформы): сводка, учителя и модераторы, подписки, битые материалы.

Платежи, начисления и сбросы пароля — в billing.py и password_reset.py, шаблоны презентаций — в present_editor.py.
"""
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import delete, func, insert, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import hash_password, require_role
from app.modules.library import access
from app.modules.library.billing import moderator
from app.modules.library.deps import data_dir
from app.modules.library.models import (AiUsage, Card, CardIssue, CreditEntry, LibTest, PlatformSubscription,
                                        Presentation, Qmj, TeachingMaterial, utcnow)
from app.modules.decisions.models import AuditLog
from app.modules.school.models import User
from app.modules.school.router import audit

router = APIRouter(prefix="/library/admin", tags=["library"])

FILE_MISSING, NO_CONTENT = "file_missing", "no_content"
RESCANNABLE = (FILE_MISSING, NO_CONTENT)  # link_dead собирает внешняя проверка ссылок — не трогаем
JUNK = {"", "none", "null", "-"}


@router.get("/stats")
def stats(user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    today = access.today()
    since = datetime.now(timezone.utc) - timedelta(days=30)
    count = lambda m, *c: db.scalar(select(func.count()).select_from(m).where(*c)) or 0  # noqa: E731
    month_start = datetime(today.year, today.month, 1, tzinfo=timezone.utc)
    return {
        "cards": count(Card), "broken_cards": count(CardIssue), "kmzh": count(Qmj), "tests": count(LibTest),
        "presentations": count(Presentation), "ai_materials": count(TeachingMaterial),
        "teachers": count(User, User.role.in_(("teacher", "curator"))),
        "subscriptions": {"active": count(PlatformSubscription, PlatformSubscription.end_date >= today),
                          "expiring_7d": count(PlatformSubscription, PlatformSubscription.end_date >= today,
                                               PlatformSubscription.end_date <= today + timedelta(days=7))},
        "grants_month": count(AuditLog, AuditLog.action == "library.grant", AuditLog.created_at >= month_start),
        "revenue_month": sum(int((r or {}).get("paid") or 0) for r in db.scalars(select(AuditLog.data).where(
            AuditLog.action == "library.grant", AuditLog.created_at >= month_start))),
        "credits_spent_month": -(db.scalar(select(func.coalesce(func.sum(CreditEntry.delta), 0)).where(
            or_(CreditEntry.reason.like("spend%"), CreditEntry.reason == "refund"),
            CreditEntry.created_at >= month_start)) or 0),
        "ai_calls_30d": count(AiUsage, AiUsage.created_at >= since),
        "ai_users_30d": db.scalar(select(func.count(func.distinct(AiUsage.user_id))).where(AiUsage.created_at >= since)) or 0,
    }


# ---------- учителя: подписка, кредиты, флаг модератора

@router.get("/users")
def users(q: str | None = None, moderators: bool = False, skip: int = Query(0, ge=0),
          limit: int = Query(25, ge=1, le=100), user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    cond = [User.role.in_(("teacher", "curator", "admin"))]
    if q and q.strip():
        like = f"%{q.strip()}%"
        cond.append(or_(User.name.ilike(like), User.phone.ilike(like), User.iin.ilike(like)))
    if moderators:
        cond.append(User.library_admin.is_(True))
    total = db.scalar(select(func.count()).select_from(User).where(*cond))
    rows = db.execute(select(User, PlatformSubscription.end_date)
                      .outerjoin(PlatformSubscription, PlatformSubscription.user_id == User.id)
                      .where(*cond).order_by(User.id.desc()).offset(skip).limit(limit)).all()
    today = access.today()
    return {"total": total, "items": [
        {"id": u.id, "name": u.name, "phone": u.phone, "iin": u.iin, "role": u.role, "library_admin": u.library_admin,
         "subscription_end": end.isoformat() if end else None, "subscribed": bool(end and end >= today),
         "credits": access.balance(db, u)} for u, end in rows]}


@router.get("/users/{uid}")
def user_card(uid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Карточка клиента для менеджера: подписка, токены, активность и история оплат/начислений."""
    u = db.get(User, uid)
    if not u or u.role not in ("teacher", "curator", "admin"):
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    sub = access.subscription(db, u.id)
    today = access.today()
    since = datetime.now(timezone.utc) - timedelta(days=30)
    logs = db.execute(select(AuditLog, User.name).outerjoin(User, User.id == AuditLog.actor_id)
                      .where(AuditLog.entity == "user", AuditLog.entity_id == u.id,
                             AuditLog.action.in_(("library.grant", "library.revoke")))
                      .order_by(AuditLog.id.desc()).limit(30)).all()
    usage = db.execute(select(AiUsage.feature, func.count()).where(AiUsage.user_id == u.id, AiUsage.created_at >= since)
                       .group_by(AiUsage.feature).order_by(func.count().desc())).all()
    return {
        "id": u.id, "name": u.name, "iin": u.iin, "phone": u.phone, "email": u.email, "role": u.role,
        "created_at": u.created_at.isoformat() if getattr(u, "created_at", None) else None,
        "subscription_end": sub.end_date.isoformat() if sub else None,
        "subscribed": bool(sub and sub.end_date >= today), "days_left": (sub.end_date - today).days if sub else None,
        "credits": access.balance(db, u), "unlimited": access.unlimited(u),
        "ai_30d": [{"feature": f, "count": n} for f, n in usage],
        "paid_total": sum(int((a.data or {}).get("paid") or 0) for a, _ in logs if a.action == "library.grant"),
        "history": [{"at": a.created_at.isoformat(), "action": a.action.split(".")[1], "by": name, **(a.data or {})}
                    for a, name in logs],
    }


@router.post("/users/{uid}/password")
def temp_password(uid: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Учитель забыл пароль (часто — старый аккаунт Ustaz): менеджер выдаёт временный пароль и отправляет его
    в WhatsApp; при входе учитель сразу задаёт свой. Только учителям — не модераторам и не админам."""
    u = db.get(User, uid)
    if not u or u.role != "teacher" or u.library_admin:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    alphabet = "abcdefghjkmnpqrstuvwxyz"
    pw = (secrets.choice(alphabet.upper()) + "".join(secrets.choice(alphabet) for _ in range(4))
          + "".join(secrets.choice("23456789") for _ in range(3)))
    u.password_hash = hash_password(pw)
    u.must_change_password = True
    audit(db, user, "library.temp_password", "user", u.id)
    db.commit()
    return {"password": pw, "login": u.iin or u.email or u.login}


class UserPatch(BaseModel):
    library_admin: bool


@router.patch("/users/{uid}")
def set_moderator(uid: int, body: UserPatch, user: User = Depends(require_role("admin")),
                  db: Session = Depends(get_db)) -> dict:
    """Модератора библиотеки назначает только админ платформы."""
    u = db.get(User, uid)
    if not u or u.role not in ("teacher", "curator", "admin"):
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    u.library_admin = body.library_admin
    audit(db, user, "library.moderator", "user", u.id, value=body.library_admin)
    db.commit()
    return {"id": u.id, "library_admin": u.library_admin}


@router.get("/subscriptions")
def subscriptions(state: str = Query("active", pattern="^(active|expiring|expired)$"), q: str | None = None,
                  skip: int = Query(0, ge=0), limit: int = Query(25, ge=1, le=100),
                  user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    today = access.today()
    cond = {"active": [PlatformSubscription.end_date >= today],
            "expiring": [PlatformSubscription.end_date >= today, PlatformSubscription.end_date <= today + timedelta(days=7)],
            "expired": [PlatformSubscription.end_date < today]}[state]
    if q and q.strip():
        like = f"%{q.strip()}%"
        cond.append(or_(User.name.ilike(like), User.phone.ilike(like), User.iin.ilike(like)))
    base = select(PlatformSubscription, User).join(User, User.id == PlatformSubscription.user_id).where(*cond)
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    rows = db.execute(base.order_by(PlatformSubscription.end_date.desc() if state == "expired"
                                    else PlatformSubscription.end_date).offset(skip).limit(limit)).all()
    return {"total": total, "items": [{"user": {"id": u.id, "name": u.name, "phone": u.phone},
                                       "end_date": s.end_date.isoformat(), "days_left": (s.end_date - today).days}
                                      for s, u in rows]}


# ---------- битые материалы

def _blank(v) -> bool:
    return v is None or str(v).strip().lower() in JUNK


def _exists(rel: str) -> bool:
    rel = str(rel).lstrip("/")
    root = data_dir()
    return ".." not in rel and any((root / p).is_file() for p in (rel, f"media/{rel}", f"uploads/{rel}"))


def _link(v) -> bool:
    return not _blank(v) and ("http://" in str(v).lower() or "https://" in str(v).lower())


def card_issue(file_path, url, video_url, video_file) -> str | None:
    """Почему материал не откроется: файла нет на диске / нет ничего. None — открывается."""
    if not _blank(file_path) and _exists(file_path):
        return None
    if _link(url) or _link(video_url) or any(not _blank(v) and _exists(v) for v in (video_url, video_file)):
        return None
    return FILE_MISSING if not _blank(file_path) else NO_CONTENT


def _files_mounted() -> None:
    # Без подключённых файлов библиотеки все карточки сочлись бы битыми и пропали бы из каталога.
    if not (data_dir() / "media").is_dir():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "library_data_not_mounted")


@router.get("/materials/stats")
def materials_stats(user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    by = dict(db.execute(select(CardIssue.issue, func.count()).group_by(CardIssue.issue)).all())
    total = db.scalar(select(func.count()).select_from(Card)) or 0
    broken = sum(by.values())
    last = db.scalar(select(func.max(CardIssue.created_at)))
    return {"total": total, "broken": broken, "healthy": total - broken, "by_issue": by,
            "last_scan": last.isoformat() if last else None}


@router.get("/materials/issues")
def material_issues(issue: str | None = None, q: str | None = None, skip: int = Query(0, ge=0),
                    limit: int = Query(25, ge=1, le=100), user: User = Depends(moderator),
                    db: Session = Depends(get_db)) -> dict:
    stmt = select(CardIssue, Card).join(Card, Card.id == CardIssue.card_id)
    if issue:
        stmt = stmt.where(CardIssue.issue == issue)
    if q and q.strip():
        stmt = stmt.where(Card.name.ilike(f"%{q.strip()}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.execute(stmt.order_by(CardIssue.card_id.desc()).offset(skip).limit(limit)).all()
    return {"total": total, "items": [{"card_id": c.id, "name": c.name, "issue": i.issue, "detail": i.detail,
                                       "grade": c.grade} for i, c in rows]}


@router.post("/materials/rescan")
def rescan(user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Проверить все карточки заново и пересобрать список битых (кроме link_dead)."""
    _files_mounted()
    rows = db.execute(select(Card.id, Card.file_path, Card.url, Card.video1_url, Card.video1_file_path)).all()
    db.execute(delete(CardIssue).where(CardIssue.issue.in_(RESCANNABLE)))
    kept = set(db.scalars(select(CardIssue.card_id)))
    now = utcnow()
    issues = [{"card_id": cid, "issue": kind, "detail": str(fp)[:500] if kind == FILE_MISSING else None,
               "created_at": now}
              for cid, fp, url, vu, vf in rows if cid not in kept and (kind := card_issue(fp, url, vu, vf))]
    for start in range(0, len(issues), 2000):
        db.execute(insert(CardIssue), issues[start:start + 2000])
    audit(db, user, "library.materials_rescan", "card", None, broken=len(issues))
    db.commit()
    out = {"checked": len(rows), "total_issues": len(issues), FILE_MISSING: 0, NO_CONTENT: 0}
    for i in issues:
        out[i["issue"]] += 1
    out["healthy"] = len(rows) - len(issues)
    return out


@router.post("/materials/issues/{card_id}/recheck")
def recheck(card_id: int, user: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """После того как модератор загрузил файл заново: карточка снова в каталоге, если открывается."""
    _files_mounted()
    c = db.get(Card, card_id)
    if not c:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    kind = card_issue(c.file_path, c.url, c.video1_url, c.video1_file_path)
    if kind is None:
        db.execute(delete(CardIssue).where(CardIssue.card_id == card_id))
        db.commit()
    return {"card_id": card_id, "healthy": kind is None, "issue": kind}
