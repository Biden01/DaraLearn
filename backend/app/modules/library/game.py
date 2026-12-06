"""Игра на уроке: живая викторина по тесту библиотеки (как Kahoot/Quizizz, но с классом и результатами).

Учитель запускает игру по своему тесту (можно выбрать класс) → на экране в классе код и QR → ученики входят
с телефона (/g) по коду и имени; вошедший в DaraLearn ученик этого класса — сразу под своим аккаунтом.
Учитель листает: лобби → вопрос (таймер) → правильный ответ и таблица → … → итог. Очки: верно — 500 + до 500 за скорость.
Итог сохраняется как результаты теста (ссылка с классом) — видно на странице класса и в карточке ученика.

Состояние в памяти процесса (uvicorn — один воркер, как и комнаты показа презентаций); живёт 6 часов.
Опрос раз в секунду, без WebSocket: проще за любым прокси и на слабом мобильном интернете.
"""
import secrets
import time
from dataclasses import dataclass, field

from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import COOKIE
from app.modules.library.deps import file_url, teacher
from app.modules.library.models import LibTestResult, TestLink, utcnow
from app.modules.library.tests_api import _class_student, _get
from app.modules.school.access import get_class
from app.modules.school.models import User

router = APIRouter(prefix="/library/game", tags=["library"])

TTL = 6 * 3600
MAX_PLAYERS = 80
LIMITS = (10, 20, 30, 60)


@dataclass
class Player:
    pid: str
    name: str
    student_id: int | None = None
    score: int = 0
    correct: int = 0
    answers: dict = field(default_factory=dict)  # индекс вопроса → (вариант, верно, очки)
    streak: int = 0


@dataclass
class Game:
    code: str
    owner_id: int
    test_id: int
    title: str
    questions: list  # [{"text", "options": [str], "right": int}]
    link_id: int
    class_id: int | None
    seconds: int
    phase: str = "lobby"  # lobby | question | reveal | final
    index: int = -1
    started: float = 0.0
    players: dict = field(default_factory=dict)  # pid → Player
    created: float = field(default_factory=time.time)
    saved: bool = False


GAMES: dict[str, Game] = {}


def _cleanup() -> None:
    now = time.time()
    for code in [c for c, g in GAMES.items() if now - g.created > TTL]:
        GAMES.pop(code, None)


def _game(code: str) -> Game:
    _cleanup()
    g = GAMES.get(code)
    if not g:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "game_not_found")
    return g


def _own(code: str, user: User) -> Game:
    g = _game(code)
    if g.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN)
    return g


def _left(g: Game) -> int:
    return max(0, round(g.seconds - (time.time() - g.started))) if g.phase == "question" else 0


def _tick(g: Game) -> None:
    """Время вышло или ответили все — показываем правильный ответ."""
    if g.phase == "question" and (_left(g) == 0 or (g.players and all(g.index in p.answers for p in g.players.values()))):
        g.phase = "reveal"


def _board(g: Game, n: int = 10) -> list[dict]:
    ps = sorted(g.players.values(), key=lambda p: (-p.score, p.name))
    return [{"name": p.name, "score": p.score, "correct": p.correct} for p in ps[:n]]


def _question(g: Game, with_key: bool) -> dict | None:
    if g.index < 0 or g.index >= len(g.questions):
        return None
    q = g.questions[g.index]
    out = {"n": g.index + 1, "total": len(g.questions), "text": q["text"], "photo": q.get("photo"), "options": q["options"]}
    if with_key:
        out["right"] = q["right"]
    return out


class StartIn(BaseModel):
    test_id: int
    class_id: int | None = None
    seconds: int = Field(20)


@router.post("", status_code=status.HTTP_201_CREATED)
def start(body: StartIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    t = _get(db, body.test_id)
    qs = []
    for q in t.questions:
        opts = [a for a in q.answers][:6]
        right = next((i for i, a in enumerate(opts) if a.is_correct), None)
        if len(opts) >= 2 and right is not None:
            qs.append({"text": q.text, "photo": file_url(q.photo), "options": [a.text for a in opts], "right": right})
    if not qs:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "no_questions")
    group = None
    if body.class_id:
        group = get_class(db, user, body.class_id).name
    link = TestLink(test_id=t.id, unique_hash=f"game-{secrets.token_urlsafe(9)}", owner_id=user.id, class_id=body.class_id,
                    group_name=f"Ойын · {group}" if group else "Ойын", is_active=False)
    db.add(link)
    db.commit()
    _cleanup()
    while True:
        code = f"{secrets.randbelow(900000) + 100000}"
        if code not in GAMES:
            break
    GAMES[code] = Game(code=code, owner_id=user.id, test_id=t.id, title=t.title, questions=qs, link_id=link.id,
                       class_id=body.class_id, seconds=body.seconds if body.seconds in LIMITS else 20)
    return {"code": code}


@router.get("/{code}/host")
def host(code: str, user: User = Depends(teacher)) -> dict:
    g = _own(code, user)
    _tick(g)
    out = {"code": g.code, "title": g.title, "phase": g.phase, "seconds": g.seconds, "left": _left(g),
           "players": [p.name for p in g.players.values()], "board": _board(g),
           "question": _question(g, with_key=g.phase in ("reveal", "final")), "total": len(g.questions)}
    if g.phase in ("question", "reveal"):
        counts = [0] * len(g.questions[g.index]["options"])
        for p in g.players.values():
            if g.index in p.answers:
                counts[p.answers[g.index][0]] += 1
        out["answered"] = sum(counts)
        out["counts"] = counts if g.phase == "reveal" else None
    return out


@router.post("/{code}/next")
def next_step(code: str, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    g = _own(code, user)
    _tick(g)
    if g.phase in ("lobby", "reveal"):
        if g.index + 1 < len(g.questions):
            g.index += 1
            g.phase, g.started = "question", time.time()
        else:
            g.phase = "final"
            _save(db, g)
    elif g.phase == "question":
        g.phase = "reveal"
    return {"phase": g.phase, "index": g.index}


@router.post("/{code}/end")
def finish(code: str, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    g = _own(code, user)
    g.phase = "final"
    _save(db, g)
    return {"phase": g.phase}


def _save(db: Session, g: Game) -> None:
    """Итог игры → результаты теста (по ссылке игры с классом). Один раз."""
    if g.saved:
        return
    g.saved = True
    asked = min(len(g.questions), g.index + 1)
    if not asked:
        return
    now = utcnow()
    for p in g.players.values():
        db.add(LibTestResult(test_id=g.test_id, link_id=g.link_id, student_id=p.student_id, student_name=p.name[:200],
                             group_name=None, correct_answers=p.correct, total_questions=asked,
                             percentage=100.0 * p.correct / asked, completed_at=now))
    link = db.get(TestLink, g.link_id)
    if link:
        link.attempts_count = len(g.players)
    db.commit()


# ---------- ученик

class JoinIn(BaseModel):
    name: str = Field("", max_length=60)


@router.post("/{code}/join")
def join(code: str, body: JoinIn, db: Session = Depends(get_db), session: str = Cookie("", alias=COOKIE)) -> dict:
    g = _game(code)
    me = None
    if g.class_id:
        link = db.get(TestLink, g.link_id)
        me = _class_student(db, link, session) if link else None
    if me:
        old = next((p for p in g.players.values() if p.student_id == me.id), None)
        if old:
            return {"player": old.pid, "name": old.name}
    name = (me.name if me else body.name).strip()
    if len(name) < 2:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "name")
    if g.phase == "final":
        raise HTTPException(status.HTTP_410_GONE, "game_over")
    if len(g.players) >= MAX_PLAYERS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "full")
    if not me and any(p.name.lower() == name.lower() for p in g.players.values()):
        raise HTTPException(status.HTTP_409_CONFLICT, "name_taken")
    p = Player(pid=secrets.token_urlsafe(12), name=name[:60], student_id=me.id if me else None)
    g.players[p.pid] = p
    return {"player": p.pid, "name": p.name}


def _player(g: Game, pid: str) -> Player:
    p = g.players.get(pid)
    if not p:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "player")
    return p


@router.get("/{code}/play/{pid}")
def play(code: str, pid: str) -> dict:
    g = _game(code)
    p = _player(g, pid)
    _tick(g)
    q = _question(g, with_key=False)
    mine = p.answers.get(g.index)
    out = {"title": g.title, "phase": g.phase, "name": p.name, "score": p.score, "left": _left(g),
           "question": {"n": q["n"], "total": q["total"], "options": len(q["options"]), "text": q["text"], "photo": q["photo"]} if q else None,
           "answered": mine is not None}
    if g.phase == "reveal" and q:
        out["result"] = {"ok": bool(mine and mine[1]), "points": mine[2] if mine else 0, "streak": p.streak}
    if g.phase == "final":
        board = sorted(g.players.values(), key=lambda x: (-x.score, x.name))
        out["rank"] = next(i for i, x in enumerate(board, 1) if x.pid == p.pid)
        out["players"] = len(board)
        out["correct"], out["asked"] = p.correct, min(len(g.questions), g.index + 1)
    return out


class AnswerIn(BaseModel):
    option: int = Field(ge=0, le=5)


@router.post("/{code}/play/{pid}")
def answer(code: str, pid: str, body: AnswerIn) -> dict:
    g = _game(code)
    p = _player(g, pid)
    _tick(g)
    if g.phase != "question":
        raise HTTPException(status.HTTP_409_CONFLICT, "not_now")
    if g.index in p.answers:
        return {"ok": True}
    q = g.questions[g.index]
    if body.option >= len(q["options"]):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "option")
    right = body.option == q["right"]
    pts = 500 + round(500 * _left(g) / g.seconds) if right else 0
    p.streak = p.streak + 1 if right else 0
    p.score += pts
    p.correct += right
    p.answers[g.index] = (body.option, right, pts)
    _tick(g)
    return {"ok": True}
