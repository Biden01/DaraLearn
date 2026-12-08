"""Обзвон базы учителей (как дозвонщик в HubSpot/Close): «Следующий звонок» выдаёт номер и закрепляет его
за менеджером на 20 минут, менеджер звонит и отмечает итог — сразу открывается следующий.

Порядок очереди: свой незаконченный → новые (свежие регистрации первыми) → перезвоны, время которых пришло.
Купившие, отказавшиеся, неверные номера и уже подписанные в очередь не попадают.
"""
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import and_, exists, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased

from app.core.db import get_db
from app.modules.library import access
from app.modules.library.billing import moderator
from app.modules.library.models import CrmCall, CrmLead, PlatformSubscription
from app.modules.school.models import User

router = APIRouter(prefix="/library/admin/crm", tags=["library-admin"])
LOCK = timedelta(minutes=20)
OPEN = ("new", "no_answer", "callback", "thinking", "wa", "skipped")  # wa — написали в WhatsApp, ждём ответа; skipped — пропустили без звонка
FINAL = ("bought", "refused", "wrong")
OUTCOMES = OPEN[1:] + FINAL
# Если менеджер не выбрал время — когда перезвонить по умолчанию
DEFAULT_NEXT = {"no_answer": timedelta(hours=3), "thinking": timedelta(days=2), "callback": timedelta(days=1), "wa": timedelta(days=1)}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _teacher():
    return and_(User.role.in_(("teacher", "curator")), User.phone.is_not(None), User.phone != "")


def _subscribed():
    return exists().where(PlatformSubscription.user_id == User.id, PlatformSubscription.end_date >= access.today())


def _free(me: User, now: datetime):
    return or_(CrmLead.locked_until.is_(None), CrmLead.locked_until < now, CrmLead.locked_by == me.id)


def _out(db: Session, u: User, lead: CrmLead | None) -> dict:
    calls = db.execute(select(CrmCall, User.name).outerjoin(User, User.id == CrmCall.manager_id)
                       .where(CrmCall.user_id == u.id).order_by(CrmCall.id.desc()).limit(20)).all()
    return {"user": {"id": u.id, "name": u.name, "phone": u.phone, "iin": u.iin, "created_at": _iso(u.created_at)},
            "status": lead.status if lead else "new", "calls": lead.calls if lead else 0,
            "note": lead.note if lead else None,
            "next_call_at": lead.next_call_at.isoformat() if lead and lead.next_call_at else None,
            "log": [{"at": c.created_at.isoformat(), "outcome": c.outcome, "note": c.note, "by": name,
                     "callback_at": c.callback_at.isoformat() if c.callback_at else None} for c, name in calls]}


def _iso(d: datetime | None) -> str | None:
    return d.isoformat() if d else None


def _lock(lead: CrmLead, me: User, now: datetime) -> None:
    lead.locked_by, lead.locked_until = me.id, now + LOCK


@router.post("/next")
def next_lead(me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Выдать следующий номер для звонка и закрепить его за мной."""
    now = _now()
    mine = db.scalar(select(CrmLead).where(CrmLead.locked_by == me.id, CrmLead.locked_until > now,
                                           CrmLead.status.in_(OPEN)).limit(1))
    if mine:
        return _out(db, db.get(User, mine.user_id), mine)
    for _ in range(5):  # двое менеджеров могли взять одного и того же — тогда берём следующего
        u = db.scalar(select(User).where(_teacher(), ~exists().where(CrmLead.user_id == User.id), ~_subscribed())
                      .order_by(User.id.desc()).limit(1))
        if not u:
            break
        lead = CrmLead(user_id=u.id, status="new", calls=0)
        _lock(lead, me, now)
        db.add(lead)
        try:
            db.commit()
            return _out(db, u, lead)
        except IntegrityError:
            db.rollback()
    due = db.scalar(select(CrmLead).join(User, User.id == CrmLead.user_id)
                    .where(CrmLead.status.in_(OPEN[1:]), CrmLead.next_call_at <= now, _free(me, now), ~_subscribed())
                    .order_by(CrmLead.next_call_at).limit(1).with_for_update(skip_locked=True, of=CrmLead))
    if due:
        _lock(due, me, now)
        db.commit()
        return _out(db, db.get(User, due.user_id), due)
    raise HTTPException(status.HTTP_404_NOT_FOUND, "queue_empty")


@router.get("/lead/{uid}")
def lead(uid: int, me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Открыть карточку (и из очереди, и по клику в таблице/поиске): закрепляем за собой,
    иначе «Пропустить»/итог звонка после ручного открытия молча не срабатывают (лид не наш)."""
    u = db.get(User, uid)
    if not u:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    ld = db.get(CrmLead, uid)
    now = _now()
    if ld and ld.status in OPEN and (ld.locked_until is None or ld.locked_until < now or ld.locked_by == me.id):
        _lock(ld, me, now)
        db.commit()
    return _out(db, u, ld)


class CallIn(BaseModel):
    outcome: str = Field(pattern="^(no_answer|callback|thinking|wa|bought|refused|wrong)$")
    note: str | None = Field(None, max_length=1000)
    callback_at: datetime | None = None


@router.post("/lead/{uid}/call")
def log_call(uid: int, body: CallIn, me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Итог звонка. Снимает закрепление; для открытых итогов ставит время следующего звонка."""
    u = db.get(User, uid)
    if not u:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    now = _now()
    lead = db.get(CrmLead, uid) or CrmLead(user_id=uid, status="new", calls=0)
    db.add(lead)
    nxt = None
    if body.outcome in DEFAULT_NEXT:
        nxt = body.callback_at or now + DEFAULT_NEXT[body.outcome]
        if nxt.tzinfo is None:
            nxt = nxt.replace(tzinfo=timezone.utc)
    note = (body.note or "").strip() or None
    db.add(CrmCall(user_id=uid, manager_id=me.id, outcome=body.outcome, note=note, callback_at=nxt))
    lead.status, lead.next_call_at, lead.last_call_at = body.outcome, nxt, now
    lead.calls = (lead.calls or 0) + 1
    lead.manager_id = me.id
    lead.note = note or lead.note
    lead.locked_by = lead.locked_until = None
    db.commit()
    return _out(db, u, lead)


@router.post("/lead/{uid}/release")
def release(uid: int, me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    """Пропустить номер без звонка: отдельный статус skipped — не путаем с no_answer (туда
    попадают только реальные дозвоны, на которые не взяли трубку), своя категория в списке
    «Обзвон» и в истории звонков. Снимает закрепление и отодвигает следующий показ — иначе
    просроченный лид тут же выдавался бы «следующим» снова, и «Пропустить» выглядело бы так,
    будто кнопка ничего не делает."""
    lead = db.get(CrmLead, uid)
    if lead and lead.locked_by == me.id:
        lead.locked_by = lead.locked_until = None
        lead.status, lead.next_call_at = "skipped", _now() + timedelta(hours=1)
        db.add(CrmCall(user_id=uid, manager_id=me.id, outcome="skipped"))
        db.commit()
    return {"ok": True}


@router.get("/stats")
def stats(me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    now = _now()
    kz = timedelta(hours=5)  # полночь по Астане (UTC+5)
    day = (now + kz).replace(hour=0, minute=0, second=0, microsecond=0) - kz
    n = lambda *c: db.scalar(select(func.count()).select_from(CrmLead).where(*c)) or 0  # noqa: E731
    calls = lambda *c: db.scalar(select(func.count()).select_from(CrmCall).where(CrmCall.created_at >= day, *c)) or 0  # noqa: E731
    fresh = db.scalar(select(func.count()).select_from(User).where(
        _teacher(), ~exists().where(CrmLead.user_id == User.id), ~_subscribed())) or 0
    return {"new": fresh, "due": n(CrmLead.status.in_(OPEN[1:]), CrmLead.next_call_at <= now),
            **{k: n(CrmLead.status == k) for k in OUTCOMES},
            "calls_today": calls(), "my_calls_today": calls(CrmCall.manager_id == me.id),
            "bought_today": calls(CrmCall.outcome == "bought")}


@router.get("/signups")
def signups(days: int = Query(30, ge=7, le=180), me: User = Depends(moderator), db: Session = Depends(get_db)) -> list[dict]:
    """Тіркелген мұғалім/куратор саны күн сайын (Астана уақыты бойынша) — обзвон тобына
    тіркелу қарқынын көрсететін график үшін."""
    kz = timedelta(hours=5)  # Астана = UTC+5
    today = (datetime.now(timezone.utc) + kz).date()
    since = datetime.now(timezone.utc) - timedelta(days=days + 1)
    counts: dict[str, int] = {}
    for ts in db.scalars(select(User.created_at).where(_teacher(), User.created_at >= since)):
        # created_at приходит в часовом поясе сессии БД (может быть не UTC) — переводим в UTC явно,
        # прежде чем сдвигать на Астану, иначе дата получается сдвинутой вдвойне.
        d = (ts.astimezone(timezone.utc) + kz).date().isoformat()
        counts[d] = counts.get(d, 0) + 1
    return [{"date": (today - timedelta(days=i)).isoformat(), "count": counts.get((today - timedelta(days=i)).isoformat(), 0)}
            for i in range(days - 1, -1, -1)]


@router.get("/leads")
def leads(state: str = Query("due", pattern="^(due|no_answer|callback|thinking|wa|skipped|bought|refused|wrong)$"),
          q: str | None = None, limit: int = Query(50, ge=1, le=200),
          me: User = Depends(moderator), db: Session = Depends(get_db)) -> dict:
    now = _now()
    cond = [CrmLead.status.in_(OPEN[1:]), CrmLead.next_call_at <= now] if state == "due" else [CrmLead.status == state]
    if q and q.strip():
        like = f"%{q.strip()}%"
        cond.append(or_(User.name.ilike(like), User.phone.ilike(like), User.iin.ilike(like)))
    mgr = aliased(User)
    base = (select(CrmLead, User, mgr.name).join(User, User.id == CrmLead.user_id)
            .outerjoin(mgr, mgr.id == CrmLead.manager_id).where(*cond))
    total = db.scalar(select(func.count()).select_from(base.subquery()))
    order = CrmLead.next_call_at if state in OPEN else CrmLead.last_call_at.desc()
    rows = db.execute(base.order_by(order).limit(limit)).all()
    return {"total": total, "items": [{
        "user": {"id": u.id, "name": u.name, "phone": u.phone, "created_at": _iso(u.created_at)}, "status": ld.status, "calls": ld.calls, "note": ld.note,
        "manager": m, "next_call_at": ld.next_call_at.isoformat() if ld.next_call_at else None,
        "last_call_at": ld.last_call_at.isoformat() if ld.last_call_at else None} for ld, u, m in rows]}
