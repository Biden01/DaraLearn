"""Презентации учителя и показ на уроке.

Показ: учитель запускает показ → код вида «aq-borik-27» → компьютер в классе открывает /present/join и
подключается к WebSocket как «экран» (пока телефон не привязан, на экране QR с одноразовым токеном) →
телефон учителя сканирует QR, подключается как «пульт» и получает свой ключ (переподключения без нового QR).
Пульт листает слайды и водит лазерной указкой; экраны повторяют.

WebSocket /api/library/present/ws/{code}, JSON-кадры; учётные данные — в первом кадре, не в адресе:
  → {"type":"hello","role":"screen"} | {"type":"hello","role":"controller", pairing_token | controller_key}
    (владелец показа узнаётся по cookie dl_session)
  ← welcome, init, state, laser (экранам), pairing (экранам), paired, ended, error, pong
  → next | prev | goto{slide} | laser{x,y,on} (пульт) | request_pairing (экран) | ping
Коды закрытия: 4400 плохой hello, 4403 нельзя, 4404 нет такого показа, 4410 показ окончен, 4429 перебор кодов.
Комнаты живут в памяти процесса (present_rooms) — один воркер uvicorn.
"""
import asyncio
import hashlib
import logging
import math
import secrets
import shutil
import time
from collections import deque
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import (APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile, WebSocket,
                     WebSocketDisconnect, status)
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.core.db import SessionLocal, get_db
from app.core.security import COOKIE
from app.modules.library import present_link, slides
from app.modules.library.deps import data_dir, save_upload, teacher
from app.modules.library.models import Presentation, PresentationSession
from app.modules.library.present_rooms import CONTROLLER, SCREEN, Client, Room, registry
from app.modules.library.show_codes import generate_show_code, normalize_show_code
from app.modules.school.models import User

router = APIRouter(prefix="/library/present", tags=["library"])
log = logging.getLogger(__name__)

SESSION_TTL = timedelta(hours=12)
MAX_LIVE_PER_OWNER = 5
HELLO_TIMEOUT = 10
MISS_LIMIT, MISS_WINDOW = 20, 600  # коды короткие — ограничиваем перебор с одного адреса
_misses: dict[str, deque[float]] = {}


def status_of(p: Presentation) -> str:
    return (p.status or "").lower()


def slide_urls(p: Presentation) -> list[str]:
    v = int(p.updated_at.timestamp()) if p.updated_at else 0  # ?v= — после пересборки браузер берёт новые картинки
    return [f"/media/{path}?v={v}" for path in (p.slide_image_paths or [])]


def _out(p: Presentation) -> dict:
    return {"id": p.id, "title": p.title, "source": (p.source or "").lower(), "status": status_of(p),
            "slide_count": p.slide_count or 0, "slides": slide_urls(p), "error": p.error_message,
            "created_at": p.created_at.isoformat() if p.created_at else None}


# ---------- презентации

@router.get("/presentations")
def presentations(user: User = Depends(teacher), db: Session = Depends(get_db)) -> list[dict]:
    return [_out(p) for p in db.scalars(select(Presentation).where(Presentation.owner_id == user.id)
                                        .order_by(Presentation.id.desc()))]


def own(db: Session, user: User, pid: int) -> Presentation:
    p = db.get(Presentation, pid)
    if not p or p.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    return p


@router.get("/presentations/{pid}")
def presentation(pid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    return _out(own(db, user, pid))


@router.post("/presentations/upload", status_code=status.HTTP_201_CREATED)
def upload(background: BackgroundTasks, file: UploadFile = File(...), title: str = Form("", max_length=300),
           user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """PDF или PPTX → картинки слайдов в фоне (статус processing → ready | failed)."""
    rel = save_upload(file, "presentation_sources")[0]
    p = Presentation(owner_id=user.id, title=(title.strip() or file.filename or "Презентация")[:300],
                     source=slides.UPLOAD, original_filename=(file.filename or "")[:300] or None,
                     status=slides.PROCESSING, slide_image_paths=[])
    db.add(p)
    db.commit()
    background.add_task(slides.process, p.id, rel)
    return _out(p)


class LinkIn(BaseModel):
    url: str = Field(min_length=8, max_length=2000)
    title: str = Field("", max_length=300)


@router.post("/presentations/link", status_code=status.HTTP_201_CREATED)
def from_link(body: LinkIn, background: BackgroundTasks, user: User = Depends(teacher),
              db: Session = Depends(get_db)) -> dict:
    """Ссылка на Google Slides / Google Drive / PDF / PPTX → сервер скачивает файл в фоне → слайды
    (как при загрузке). Ошибки скачивания — status failed и error = link_* (см. present_link)."""
    url = body.url.strip()
    if not url.startswith(("https://", "http://")):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "bad_url")
    title = body.title.strip()
    p = Presentation(owner_id=user.id, title=(title or "Презентация")[:300], source=slides.UPLOAD,
                     original_filename=url[:300], status=slides.PROCESSING, slide_image_paths=[])
    db.add(p)
    db.commit()
    background.add_task(present_link.fetch_and_process, p.id, url, not title)
    return _out(p)


class Rename(BaseModel):
    title: str = Field(min_length=1, max_length=300)


@router.patch("/presentations/{pid}")
def rename(pid: int, body: Rename, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    p = own(db, user, pid)
    p.title = body.title.strip()
    db.commit()
    return _out(p)


@router.delete("/presentations/{pid}", status_code=status.HTTP_204_NO_CONTENT)
async def delete(pid: int, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    p = own(db, user, pid)
    codes = list(db.scalars(select(PresentationSession.show_code).where(
        PresentationSession.presentation_id == p.id, PresentationSession.is_active.is_(True))))
    db.delete(p)
    db.commit()
    for code in codes:
        await registry.close_room(code, {"type": "ended"})
    shutil.rmtree(data_dir() / "media" / "presentations" / str(pid), ignore_errors=True)


# ---------- показ: REST

def _hash(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def _ip(headers, fallback: str | None) -> str:
    fwd = [p.strip() for p in (headers.get("x-forwarded-for") or "").split(",") if p.strip()]
    return fwd[0][:64] if fwd else (fallback or "unknown")


def _too_many(ip: str) -> bool:
    q = _misses.get(ip)
    if not q:
        return False
    cutoff = time.monotonic() - MISS_WINDOW
    while q and q[0] < cutoff:
        q.popleft()
    return len(q) >= MISS_LIMIT


def _miss(ip: str) -> None:
    _misses.setdefault(ip, deque()).append(time.monotonic())
    if len(_misses) > 10_000:
        _misses.clear()


def _live(db: Session, code: str | None, lock: bool = False) -> PresentationSession | None:
    if not code:
        return None
    q = select(PresentationSession).where(PresentationSession.show_code == code)
    s = db.scalar(q.with_for_update() if lock else q)
    return s if s and s.is_live() else None


def _end(s: PresentationSession, now: datetime) -> None:
    s.is_active, s.ended_at = False, now
    s.show_code = f"{s.show_code}#{s.id}"  # освобождаем запоминаемый код, строку оставляем для истории


class StartIn(BaseModel):
    presentation_id: int


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
async def start(body: StartIn, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    """Начать показ. Повторный запуск той же презентации завершает её прежний показ."""
    p = own(db, user, body.presentation_id)
    if status_of(p) != "ready" or not p.slide_image_paths:
        raise HTTPException(status.HTTP_409_CONFLICT, "presentation_not_ready")
    now = datetime.now(timezone.utc)
    live = list(db.scalars(select(PresentationSession).where(
        PresentationSession.owner_id == user.id, PresentationSession.is_active.is_(True),
        PresentationSession.expires_at > now).order_by(PresentationSession.created_at)))
    same = [s for s in live if s.presentation_id == p.id]
    others = [s for s in live if s.presentation_id != p.id]
    ended = []
    for old in same + others[:max(0, len(others) - (MAX_LIVE_PER_OWNER - 1))]:
        ended.append(old.show_code)
        _end(old, now)
    db.flush()
    for _ in range(20):
        code = generate_show_code()
        if not db.scalar(select(PresentationSession.id).where(PresentationSession.show_code == code)):
            break
    else:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "show_code_exhausted")
    s = PresentationSession(presentation_id=p.id, owner_id=user.id, show_code=code,
                            pairing_token=secrets.token_urlsafe(24), controller_key_hashes=[], current_slide=0,
                            is_active=True, expires_at=now + SESSION_TTL)
    db.add(s)
    db.commit()
    for c in ended:
        await registry.close_room(c, {"type": "ended"})
    return {"show_code": s.show_code, "pairing_token": s.pairing_token, "presentation_id": p.id, "title": p.title,
            "slide_count": len(p.slide_image_paths), "current_slide": 0, "expires_at": s.expires_at.isoformat()}


@router.get("/sessions/{code}")
def public_session(code: str, request: Request, db: Session = Depends(get_db)) -> dict:
    """Без входа: что проверяет страница /present/join перед открытием экрана."""
    ip = _ip(request.headers, request.client.host if request.client else None)
    if _too_many(ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts")
    s = _live(db, normalize_show_code(code))
    if s is None:
        _miss(ip)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "show_not_found")
    p = db.get(Presentation, s.presentation_id)
    room = registry.get(s.show_code)
    return {"show_code": s.show_code, "title": p.title, "slide_count": len(p.slide_image_paths or []),
            "slide_urls": slide_urls(p), "current_slide": room.current_slide if room else s.current_slide,
            "expires_at": s.expires_at.isoformat()}


def _owned(db: Session, code: str, user: User) -> PresentationSession:
    s = _live(db, normalize_show_code(code))
    if s is None or s.owner_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "show_not_found")
    return s


@router.get("/sessions/{code}/pairing")
def pairing(code: str, user: User = Depends(teacher), db: Session = Depends(get_db)) -> dict:
    return {"pairing_token": _owned(db, code, user).pairing_token}


@router.post("/sessions/{code}/end", status_code=status.HTTP_204_NO_CONTENT)
async def end(code: str, user: User = Depends(teacher), db: Session = Depends(get_db)) -> None:
    s = _owned(db, code, user)
    real = s.show_code
    _end(s, datetime.now(timezone.utc))
    db.commit()
    await registry.close_room(real, {"type": "ended"})


# ---------- показ: WebSocket

_tasks: set[asyncio.Task] = set()


def _spawn(coro) -> None:
    t = asyncio.create_task(coro)
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)


def _save_slide_sync(session_id: int, slide: int) -> None:
    with SessionLocal() as db:
        db.execute(update(PresentationSession).where(PresentationSession.id == session_id).values(current_slide=slide))
        db.commit()


async def _save_slide(session_id: int, slide: int) -> None:
    try:
        await run_in_threadpool(_save_slide_sync, session_id, slide)
    except Exception:
        log.exception("present: не сохранилась позиция слайда, показ %s", session_id)


async def _reject(ws: WebSocket, code: int, reason: str) -> None:
    try:
        await ws.send_json({"type": "error", "code": reason})
        await ws.close(code=code)
    except Exception:
        pass


def _session_user_id(ws: WebSocket) -> int | None:
    token = ws.cookies.get(COOKIE)
    if not token:
        return None
    try:
        return int(jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])["sub"])
    except Exception:
        return None


def _join_sync(code: str, role: str, hello: dict, user_id: int | None) -> dict:
    """Проверка в базе (в потоке): показ жив, пульт имеет право. Одноразовый токен QR после привязки меняется."""
    with SessionLocal() as db:
        s = _live(db, code, lock=role == CONTROLLER)
        if s is None:
            return {"error": (4404, "show_not_found")}
        new_key = None
        if role == CONTROLLER:
            allowed = False
            key, token = hello.get("controller_key"), hello.get("pairing_token")
            if user_id is not None and user_id == s.owner_id:
                allowed = True
            elif isinstance(key, str) and key:
                allowed = _hash(key) in (s.controller_key_hashes or [])
            elif isinstance(token, str) and token and secrets.compare_digest(token, s.pairing_token):
                new_key = secrets.token_urlsafe(32)
                s.controller_key_hashes = [*(s.controller_key_hashes or []), _hash(new_key)][-20:]
                s.pairing_token = secrets.token_urlsafe(24)
                allowed = True
            if not allowed:
                return {"error": (4403, "pairing_invalid")}
            db.commit()
        p = db.get(Presentation, s.presentation_id)
        return {"session_id": s.id, "owner_id": s.owner_id, "slide": s.current_slide, "pairing": s.pairing_token,
                "urls": slide_urls(p), "title": p.title, "new_key": new_key}


def _pairing_sync(code: str) -> str | None:
    with SessionLocal() as db:
        s = _live(db, code)
        return s.pairing_token if s else None


async def _change_slide(room: Room, msg: dict) -> None:
    async with room.lock:
        if msg["type"] == "next":
            target = room.current_slide + 1
        elif msg["type"] == "prev":
            target = room.current_slide - 1
        else:
            slide = msg.get("slide")
            if not isinstance(slide, int) or isinstance(slide, bool):
                return
            target = slide
        target = room.clamp_slide(target)
        if target == room.current_slide:
            return
        room.current_slide = target
        state = room.state_message()
    await room.broadcast(state)
    _spawn(_save_slide(room.session_id, target))


def _unit(v) -> float | None:
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v)):
        return None
    return max(0.0, min(1.0, float(v)))


@router.websocket("/ws/{code}")
async def present_ws(ws: WebSocket, code: str):
    await ws.accept()
    ip = _ip(ws.headers, ws.client.host if ws.client else None)
    if _too_many(ip):
        return await _reject(ws, 4429, "too_many_attempts")
    try:
        hello = await asyncio.wait_for(ws.receive_json(), timeout=HELLO_TIMEOUT)
    except (asyncio.TimeoutError, WebSocketDisconnect, ValueError, KeyError):
        return await _reject(ws, 4400, "bad_hello")
    if not isinstance(hello, dict) or hello.get("type") != "hello" or hello.get("role") not in (SCREEN, CONTROLLER):
        return await _reject(ws, 4400, "bad_hello")
    role = hello["role"]
    norm = normalize_show_code(code)
    info = await run_in_threadpool(_join_sync, norm, role, hello, _session_user_id(ws)) if norm else \
        {"error": (4404, "show_not_found")}
    if "error" in info:
        if info["error"][0] == 4404:
            _miss(ip)
        return await _reject(ws, *info["error"])

    client = Client(websocket=ws, role=role)
    room = await registry.join(client, show_code=norm, session_id=info["session_id"], owner_id=info["owner_id"],
                               title=info["title"], slide_urls=info["urls"], current_slide=info["slide"])
    try:
        welcome = {"type": "welcome", "role": role}
        if info["new_key"]:
            welcome["controller_key"] = info["new_key"]
        await client.send(welcome)
        await client.send(room.init_message())
        if role == SCREEN and room.count(CONTROLLER) == 0:
            await client.send({"type": "pairing", "pairing_token": info["pairing"]})
        if role == CONTROLLER and info["new_key"]:
            await room.broadcast({"type": "paired"}, role=SCREEN)
        await room.broadcast(room.state_message(), exclude=client)
        while True:
            msg = await ws.receive_json()
            if not isinstance(msg, dict):
                continue
            kind = msg.get("type")
            if kind in ("next", "prev", "goto"):
                await _change_slide(room, msg)
            elif kind == "laser" and role == CONTROLLER:
                x, y = _unit(msg.get("x")), _unit(msg.get("y"))
                if x is not None and y is not None:
                    room.laser = {"x": x, "y": y, "on": bool(msg.get("on"))}
                    await room.broadcast({"type": "laser", **room.laser}, role=SCREEN)
            elif kind == "request_pairing" and role == SCREEN:
                token = await run_in_threadpool(_pairing_sync, room.show_code)
                if token:
                    await room.broadcast({"type": "pairing", "pairing_token": token}, role=SCREEN)
            elif kind == "ping":
                await client.send({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError):
        pass
    except ValueError:
        try:
            await ws.close(code=4400)
        except Exception:
            pass
    finally:
        await registry.leave(room, client)
        if role == CONTROLLER and room.count(CONTROLLER) == 0 and room.laser.get("on"):
            room.laser = {**room.laser, "on": False}
            await room.broadcast({"type": "laser", **room.laser}, role=SCREEN)
        await room.broadcast(room.state_message())
