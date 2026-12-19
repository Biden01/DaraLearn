"""Scrum-доска команды (как в Trello): колонки, карточки, исполнители, закрытие спринта,
burndown и velocity, ретроспектива спринта, daily stand-up."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import require_role
from app.modules.dev import verify
from app.modules.dev.models import DevSprint, DevStandup, DevTask
from app.modules.school.models import User

router = APIRouter(prefix="/dev", tags=["dev"])

COLUMNS = ("backlog", "todo", "doing", "review", "done")
TEAM = ("era", "daul", "ali", "gala")
LEAD = "daul"  # CEO: только он меняет исполнителя у уже назначенной карточки
Column = Literal["backlog", "todo", "doing", "review", "done"]
Assignee = Literal["", "era", "daul", "ali", "gala"]
Label = Literal["", "feature", "bug", "design", "content", "infra"]
LOCAL_TZ = timezone(timedelta(hours=5))  # Казахстан: дни burndown и stand-up — по Астане
DEFAULT_SPRINT_DAYS = 14  # длина спринта для идеальной линии, пока нет закрытых спринтов с датами


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = Field(default="", max_length=5000)
    column: Column = "backlog"
    assignee: Assignee = ""
    points: int = Field(default=0, ge=0, le=100)
    label: Label = ""
    week: date | None = None  # понедельник недели, на которую это цель


class TaskPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    column: Column | None = None
    position: float | None = None
    assignee: Assignee | None = None
    points: int | None = Field(default=None, ge=0, le=100)
    label: Label | None = None
    week: date | None = None


def out(t: DevTask) -> dict:
    return {"id": t.id, "title": t.title, "description": t.description, "column": t.column, "position": t.position,
            "assignee": t.assignee, "points": t.points, "label": t.label, "sprint": t.sprint,
            "week": t.week.isoformat() if t.week else None, "check_state": t.check_state,
            "check_evidence": t.check_evidence, "check_note": t.check_note, "claimed_at": iso(t.claimed_at),
            "checked_at": iso(t.checked_at),
            "updated_at": t.updated_at.isoformat() if t.updated_at else None}


def get_task(db: Session, task_id: int) -> DevTask:
    t = db.get(DevTask, task_id)
    if not t:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return t


def current_sprint(db: Session) -> int:
    return (db.scalar(select(func.max(DevTask.sprint))) or 0) + 1


def board_stamp(db: Session) -> str:
    """Версия доски: меняется при любом создании, правке, удалении карточки и закрытии спринта
    (count ловит удаление, max(updated_at) — правки, включая уход карточек в архив спринта)."""
    n, last = db.execute(select(func.count(), func.max(DevTask.updated_at))).one()
    return f"{n}:{last.isoformat() if last else '-'}"


@router.get("/board")
def board(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    tasks = db.scalars(select(DevTask).where(DevTask.sprint.is_(None)).order_by(DevTask.position, DevTask.id))
    return {"sprint": current_sprint(db), "columns": list(COLUMNS), "team": list(TEAM), "tasks": [out(t) for t in tasks],
            "stamp": board_stamp(db), "me": user.login if user.login in TEAM else None, "lead": LEAD,
            "this_week": monday(today_local()).isoformat()}


@router.get("/board/stamp")
def stamp(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    """Дешёвый опрос для обновления доски в реальном времени: клиент перезагружает доску, только если stamp сменился."""
    return {"stamp": board_stamp(db)}


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskIn, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    last = db.scalar(select(func.max(DevTask.position)).where(DevTask.column == payload.column, DevTask.sprint.is_(None)))
    fields = payload.model_dump()
    fields["week"] = monday(fields["week"]) if fields["week"] else None
    t = DevTask(**fields, position=(last or 0) + 1,
                done_at=datetime.now(timezone.utc) if payload.column == "done" else None)
    db.add(t)
    db.commit()
    return out(t)


@router.patch("/tasks/{task_id}")
def update_task(task_id: int, payload: TaskPatch, user: User = Depends(require_role("admin")),
                db: Session = Depends(get_db)) -> dict:
    t = get_task(db, task_id)
    was_done = t.column == "done"
    data = payload.model_dump(exclude_unset=True)
    # исполнителя назначенной карточки не переписать: иначе чужую задачу (и её галочку) можно забрать себе
    if data.get("assignee") is not None and data["assignee"] != t.assignee and t.assignee and user.login != LEAD:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "assignee_locked")
    if "week" in data:  # неделю можно снять: null — карточка без недельной цели
        t.week = monday(data.pop("week")) if data["week"] else None
    for k, v in data.items():
        if v is not None:
            setattr(t, k, v)
    if t.column == "done" and not was_done:
        t.done_at = datetime.now(timezone.utc)
    elif t.column != "done":
        t.done_at = None
    db.commit()
    return out(t)


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task_id: int, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> None:
    db.delete(get_task(db, task_id))
    db.commit()


@router.post("/sprint/close")
def close_sprint(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    """Готовые карточки уходят в архив спринта, остальные остаются на доске."""
    n = current_sprint(db)
    started = sprint_start(db)
    done = list(db.scalars(select(DevTask).where(DevTask.column == "done", DevTask.sprint.is_(None))))
    for t in done:
        t.sprint = n
    if done:
        db.merge(DevSprint(number=n, started_at=started, closed_at=datetime.now(timezone.utc)))
    db.commit()
    return {"sprint": n, "closed": len(done), "points": sum(t.points for t in done)}


@router.get("/sprints")
def sprints(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> list[dict]:
    """Закрытые спринты, новые сверху: задачи и очки (velocity), сроки, есть ли ретроспектива."""
    rows = db.execute(select(DevTask.sprint, func.count(), func.sum(DevTask.points))
                      .where(DevTask.sprint.is_not(None)).group_by(DevTask.sprint).order_by(DevTask.sprint.desc())).all()
    meta = {sp.number: sp for sp in db.scalars(select(DevSprint))}
    res = []
    for s, n, p in rows:
        sp = meta.get(s)
        res.append({"sprint": s, "tasks": n, "points": p or 0,
                    "started_at": iso(sp.started_at) if sp else None, "closed_at": iso(sp.closed_at) if sp else None,
                    "has_retro": bool(sp and (sp.retro_good or sp.retro_improve or sp.retro_actions))})
    return res


def iso(dt: datetime | None) -> str | None:
    return dt.isoformat() if dt else None


def local_day(dt: datetime) -> date:
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(LOCAL_TZ).date()


def today_local() -> date:
    return datetime.now(LOCAL_TZ).date()


def sprint_start(db: Session) -> datetime:
    """Начало текущего спринта: закрытие прошлого, а до первого закрытия — самая старая карточка на доске."""
    last = db.scalar(select(func.max(DevSprint.closed_at)))
    if last:
        return last
    first = db.scalar(select(func.min(DevTask.created_at)).where(DevTask.sprint.is_(None)))
    return first or datetime.now(timezone.utc)


def typical_length(db: Session) -> int:
    """Средняя длина прошлых спринтов в днях (по последним трём с известными датами)."""
    rows = db.scalars(select(DevSprint).where(DevSprint.started_at.is_not(None), DevSprint.closed_at.is_not(None))
                      .order_by(DevSprint.number.desc()).limit(3)).all()
    days = [max(1, (local_day(r.closed_at) - local_day(r.started_at)).days) for r in rows]
    return round(sum(days) / len(days)) if days else DEFAULT_SPRINT_DAYS


@router.get("/burndown")
def burndown(user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    """Burndown текущего спринта: сколько очков осталось на конец каждого дня.
    Объём — карточки на доске вне бэклога; готовой карточка считается с момента попадания в «Готово»."""
    scope = list(db.scalars(select(DevTask).where(DevTask.sprint.is_(None), DevTask.column != "backlog")))
    total = sum(t.points for t in scope)
    start, end = local_day(sprint_start(db)), today_local()
    if start > end:
        start = end
    done_by_day: dict[date, int] = {}
    for t in scope:
        if t.column == "done" and t.done_at:
            d = max(local_day(t.done_at), start)  # готово до начала спринта — сгорело в первый день
            done_by_day[d] = done_by_day.get(d, 0) + t.points
    days, burned, d = [], 0, start
    while d <= end:
        burned += done_by_day.get(d, 0)
        days.append({"day": d.isoformat(), "remaining": total - burned})
        d += timedelta(days=1)
    return {"sprint": current_sprint(db), "start": start.isoformat(), "scope": total,
            "length": typical_length(db), "days": days}


class RetroIn(BaseModel):
    good: str = Field(default="", max_length=5000)
    improve: str = Field(default="", max_length=5000)
    actions: str = Field(default="", max_length=5000)


def retro_out(n: int, sp: DevSprint | None) -> dict:
    return {"sprint": n, "good": sp.retro_good if sp else "", "improve": sp.retro_improve if sp else "",
            "actions": sp.retro_actions if sp else "", "updated_at": iso(sp.updated_at) if sp and sp.updated_at else None}


def closed_sprint(db: Session, n: int) -> None:
    if not db.scalar(select(func.count()).select_from(DevTask).where(DevTask.sprint == n)) and not db.get(DevSprint, n):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "sprint_not_closed")


@router.get("/sprints/{n}/retro")
def get_retro(n: int, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    closed_sprint(db, n)
    return retro_out(n, db.get(DevSprint, n))


@router.put("/sprints/{n}/retro")
def put_retro(n: int, payload: RetroIn, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    closed_sprint(db, n)
    sp = db.get(DevSprint, n) or DevSprint(number=n)
    sp.retro_good, sp.retro_improve, sp.retro_actions = payload.good.strip(), payload.improve.strip(), payload.actions.strip()
    db.add(sp)
    db.commit()
    return retro_out(n, sp)


class StandupIn(BaseModel):
    yesterday: str = Field(default="", max_length=3000)
    today: str = Field(default="", max_length=3000)
    blockers: str = Field(default="", max_length=3000)


def standup_out(s: DevStandup) -> dict:
    return {"member": s.member, "yesterday": s.yesterday, "today": s.today, "blockers": s.blockers,
            "updated_at": iso(s.updated_at)}


@router.get("/standup")
def get_standup(day: date | None = None, user: User = Depends(require_role("admin")),
                db: Session = Depends(get_db)) -> dict:
    """Записи stand-up за день (по умолчанию сегодня по Астане). me — кто из команды смотрит: пишет только за себя."""
    day = day or today_local()
    rows = db.scalars(select(DevStandup).where(DevStandup.day == day)).all()
    return {"day": day.isoformat(), "today": today_local().isoformat(), "team": list(TEAM),
            "me": user.login if user.login in TEAM else None, "lead": LEAD, "entries": [standup_out(r) for r in rows]}


@router.put("/standup")
def put_standup(payload: StandupIn, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    """Своя запись за сегодня: создать или поправить. Прошлые дни не меняются — это история."""
    if user.login not in TEAM:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_in_team")
    day = today_local()
    row = db.scalar(select(DevStandup).where(DevStandup.day == day, DevStandup.member == user.login))
    if not row:
        row = DevStandup(day=day, member=user.login)
        db.add(row)
    row.yesterday, row.today, row.blockers = payload.yesterday.strip(), payload.today.strip(), payload.blockers.strip()
    db.commit()
    return standup_out(row)


def monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


class ClaimIn(BaseModel):
    evidence: str = Field(default="", max_length=2000)


class ReviewIn(BaseModel):
    ok: bool
    note: str = Field(default="", max_length=500)


def team_login(user: User) -> str:
    if user.login not in TEAM:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_in_team")
    return user.login


@router.post("/tasks/{task_id}/claim")
def claim(task_id: int, payload: ClaimIn, background: BackgroundTasks, user: User = Depends(require_role("admin")),
          db: Session = Depends(get_db)) -> dict:
    """Исполнитель ставит галочку «сделано» и пишет, что сделал. Галочку ставит не он, а проверка:
    сервер ищет коммиты [dev-<id>] в main, смотрит CI и просит ИИ сверить сделанное с задачей."""
    me = team_login(user)
    t = get_task(db, task_id)
    if t.assignee != me:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_assignee")
    if t.check_state in ("checking", "done"):
        raise HTTPException(status.HTTP_409_CONFLICT, t.check_state)
    t.check_state, t.check_evidence, t.check_note = "checking", payload.evidence.strip(), ""
    t.claimed_at, t.checked_at = datetime.now(timezone.utc), None
    db.commit()
    background.add_task(verify.run, t.id)
    return out(t)


@router.post("/tasks/{task_id}/uncheck")
def uncheck(task_id: int, user: User = Depends(require_role("admin")), db: Session = Depends(get_db)) -> dict:
    """Снять свою галочку (✗ или ожидание) — например, чтобы доделать и отправить снова."""
    me = team_login(user)
    t = get_task(db, task_id)
    if t.assignee != me:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_assignee")
    if t.check_state == "done":
        raise HTTPException(status.HTTP_409_CONFLICT, "done")
    t.check_state, t.check_note, t.claimed_at, t.checked_at = "", "", None, None
    db.commit()
    return out(t)


@router.post("/tasks/{task_id}/review")
def review(task_id: int, payload: ReviewIn, user: User = Depends(require_role("admin")),
           db: Session = Depends(get_db)) -> dict:
    """Ручное подтверждение, когда автопроверка не может решить сама (дизайн, контент, нет связи с GitHub).
    Подтверждает другой участник команды — не исполнитель."""
    me = team_login(user)
    t = get_task(db, task_id)
    if t.assignee == me:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "own_task")
    # подтвердить можно только то, что ждёт человека; ✗ от проверки руками не перебить — доделать и отправить снова.
    # Отклонить можно и уже засчитанное, если команда видит, что сделано не по-настоящему.
    allowed = ("manual",) if payload.ok else ("manual", "done")
    if t.check_state not in allowed:
        raise HTTPException(status.HTTP_409_CONFLICT, t.check_state or "empty")
    note = payload.note.strip() or ("Подтвердил" if payload.ok else "Отклонил")
    verify.apply(t, "done" if payload.ok else "failed", f"{me}: {note}")
    if not payload.ok and t.column == "done":
        t.column, t.done_at = "review", None
    db.commit()
    return out(t)


@router.post("/tasks/{task_id}/recheck")
def recheck(task_id: int, background: BackgroundTasks, user: User = Depends(require_role("admin")),
            db: Session = Depends(get_db)) -> dict:
    """Проверить ещё раз (например, после нового коммита): любой участник команды."""
    team_login(user)
    t = get_task(db, task_id)
    if t.check_state not in ("failed", "manual"):
        raise HTTPException(status.HTTP_409_CONFLICT, t.check_state or "empty")
    t.check_state, t.check_note = "checking", ""
    db.commit()
    background.add_task(verify.run, t.id)
    return out(t)
