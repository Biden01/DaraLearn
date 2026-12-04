"""
Live classroom shows of a ready Presentation (Present mode, part 2).

Flow:
  1. The teacher starts a show:   POST /present/sessions  (JWT)  -> show_code
  2. The classroom computer opens /present/join, types the show code and
     connects to the WebSocket as a "screen". While no phone is paired it
     shows a QR code with the one-time pairing token.
  3. The teacher scans it: the phone opens /present/control/{code}/{token},
     connects as a "controller" and receives its own controller key, kept
     in the browser so reconnects (screen lock, network blips) don't need a
     new QR. The pairing token is rotated, so the QR on the board is dead.
  4. Phone -> server -> screens: slide changes and the laser pointer.

Presentation CRUD (upload/generate/convert) lives in present.py; this file
only reads Presentation rows.

WebSocket protocol (/present/ws/{show_code}), JSON text frames. Credentials
go in the first frame rather than the URL so they never land in access logs.

  client -> server, first frame within 10 s:
    {"type": "hello", "role": "screen"}
    {"type": "hello", "role": "controller", "pairing_token": "..."}   # from the QR
    {"type": "hello", "role": "controller", "controller_key": "..."}  # reconnect
    {"type": "hello", "role": "controller"}  # the owner: platform session cookie dl_session
  server -> client:
    {"type": "welcome", "role": ..., "controller_key"?: "..."}        # key only on a new pairing
    {"type": "init", show_code, title, slide_urls, slide, slide_count, screens, controllers, laser}
    {"type": "state", slide, slide_count, screens, controllers}       # on any change
    {"type": "laser", x, y, on}                                        # screens only
    {"type": "pairing", pairing_token}                                 # screens only
    {"type": "paired"}                                                 # screens: hide the QR
    {"type": "ended"}                                                  # then the socket closes
    {"type": "error", code}                                            # then the socket closes
    {"type": "pong"}
  client -> server afterwards:
    {"type": "next"} | {"type": "prev"} | {"type": "goto", "slide": n}  # screens and controllers
    {"type": "laser", "x": 0..1, "y": 0..1, "on": bool}                 # controllers
    {"type": "request_pairing"}                                         # screens
    {"type": "ping"}

Close codes: 4400 bad hello, 4403 not allowed, 4404 no such live show,
4410 show ended, 4429 too many wrong show codes from this address.
"""
import asyncio
import hashlib
import logging
import math
import secrets
import time
from collections import deque
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.api.deps import get_current_user, get_db
from src.core.security import SESSION_COOKIE, user_id_from_session
from src.db.session import async_session_maker
from src.models.presentation import Presentation, PresentationStatus
from src.models.presentation_session import PresentationSession
from src.models.user import User
from src.schemas.present_session import (
    PairingTokenResponse,
    PresentationSessionCreate,
    PresentationSessionOwnerResponse,
    PresentationSessionPublicResponse,
)
from src.services.present_rooms import CONTROLLER, SCREEN, Client, Room, registry
from src.services.show_codes import generate_show_code, normalize_show_code

router = APIRouter()
logger = logging.getLogger(__name__)

SESSION_TTL = timedelta(hours=12)
MAX_LIVE_SESSIONS_PER_OWNER = 5
HELLO_TIMEOUT_SECONDS = 10

# Show codes are short on purpose, so throttle guessing: an address that
# asks for too many codes that don't exist gets refused for a while.
LOOKUP_MISS_LIMIT = 20
LOOKUP_MISS_WINDOW_SECONDS = 600
_lookup_misses: dict[str, deque[float]] = {}


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------

def _hash_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def _slide_urls(presentation: Presentation) -> list[str]:
    v = int(presentation.updated_at.timestamp()) if presentation.updated_at else 0
    return [f"/media/{path}?v={v}" for path in presentation.slide_image_paths]


def _client_ip(headers, fallback: str | None) -> str:
    # Two nginx hops each append to X-Forwarded-For: the host nginx adds the
    # real client, the container nginx adds the host. Anything before that
    # was sent by the client itself and can't be trusted, so take the
    # second-to-last entry.
    forwarded = [p.strip() for p in (headers.get("x-forwarded-for") or "").split(",") if p.strip()]
    if len(forwarded) >= 2:
        return forwarded[-2]
    if forwarded:
        return forwarded[-1]
    return fallback or "unknown"


def _too_many_misses(ip: str) -> bool:
    misses = _lookup_misses.get(ip)
    if not misses:
        return False
    cutoff = time.monotonic() - LOOKUP_MISS_WINDOW_SECONDS
    while misses and misses[0] < cutoff:
        misses.popleft()
    if not misses:
        _lookup_misses.pop(ip, None)
        return False
    return len(misses) >= LOOKUP_MISS_LIMIT


def _record_miss(ip: str) -> None:
    _lookup_misses.setdefault(ip, deque()).append(time.monotonic())
    # Keep the table from growing without bound under a scan.
    if len(_lookup_misses) > 10_000:
        _lookup_misses.clear()


async def _get_live_session(db: AsyncSession, show_code: str, *, for_update: bool = False):
    query = select(PresentationSession).where(PresentationSession.show_code == show_code)
    if for_update:
        query = query.with_for_update()
    session = await db.scalar(query)
    if session is None or not session.is_live():
        return None
    return session


async def _lookup_public(request: Request, raw_code: str, db: AsyncSession) -> PresentationSession:
    ip = _client_ip(request.headers, request.client.host if request.client else None)
    if _too_many_misses(ip):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="too_many_attempts")
    show_code = normalize_show_code(raw_code)
    session = await _get_live_session(db, show_code) if show_code else None
    if session is None:
        _record_miss(ip)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="show_not_found")
    return session


async def _get_owned_live_session(db: AsyncSession, raw_code: str, user: User) -> PresentationSession:
    show_code = normalize_show_code(raw_code)
    session = await _get_live_session(db, show_code) if show_code else None
    if session is None or session.owner_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="show_not_found")
    return session


async def _new_unique_show_code(db: AsyncSession) -> str:
    for _ in range(20):
        code = generate_show_code()
        taken = await db.scalar(
            select(PresentationSession.id).where(PresentationSession.show_code == code)
        )
        if taken is None:
            return code
    raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="show_code_exhausted")


def _end(session: PresentationSession, now: datetime) -> None:
    session.is_active = False
    session.ended_at = now
    # Free the memorable code for reuse; keep the row for history.
    session.show_code = f"{session.show_code}#{session.id}"


# --------------------------------------------------------------------------
# REST
# --------------------------------------------------------------------------

@router.post("/sessions", response_model=PresentationSessionOwnerResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    body: PresentationSessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Start a classroom show of one of the teacher's ready presentations.

    Starting a presentation again ends its previous show, so there is only
    ever one live code per presentation."""
    presentation = await db.get(Presentation, body.presentation_id)
    if presentation is None or presentation.owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
    if presentation.status != PresentationStatus.READY or not presentation.slide_image_paths:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="presentation_not_ready")

    now = datetime.now(timezone.utc)
    live = (
        await db.scalars(
            select(PresentationSession)
            .where(
                PresentationSession.owner_id == current_user.id,
                PresentationSession.is_active.is_(True),
                PresentationSession.expires_at > now,
            )
            .order_by(PresentationSession.created_at)
        )
    ).all()

    ended_codes = []
    same_presentation = [s for s in live if s.presentation_id == presentation.id]
    others = [s for s in live if s.presentation_id != presentation.id]
    # Over the cap, the oldest other shows make way.
    overflow = others[: max(0, len(others) - (MAX_LIVE_SESSIONS_PER_OWNER - 1))]
    for old in same_presentation + overflow:
        ended_codes.append(old.show_code)
        _end(old, now)
    await db.flush()

    session = PresentationSession(
        presentation_id=presentation.id,
        owner_id=current_user.id,
        show_code=await _new_unique_show_code(db),
        pairing_token=secrets.token_urlsafe(24),
        controller_key_hashes=[],
        current_slide=0,
        is_active=True,
        expires_at=now + SESSION_TTL,
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)

    for code in ended_codes:
        await registry.close_room(code, {"type": "ended"})

    return PresentationSessionOwnerResponse(
        show_code=session.show_code,
        pairing_token=session.pairing_token,
        presentation_id=presentation.id,
        title=presentation.title,
        slide_count=len(presentation.slide_image_paths),
        current_slide=session.current_slide,
        expires_at=session.expires_at,
    )


@router.get("/sessions/{show_code}", response_model=PresentationSessionPublicResponse)
async def get_session_public(show_code: str, request: Request, db: AsyncSession = Depends(get_db)):
    """Public: what the /present/join page checks before opening the screen."""
    session = await _lookup_public(request, show_code, db)
    presentation = await db.get(Presentation, session.presentation_id)
    room = registry.get(session.show_code)
    return PresentationSessionPublicResponse(
        show_code=session.show_code,
        title=presentation.title,
        slide_count=len(presentation.slide_image_paths),
        slide_urls=_slide_urls(presentation),
        current_slide=room.current_slide if room else session.current_slide,
        expires_at=session.expires_at,
    )


@router.get("/sessions/{show_code}/pairing", response_model=PairingTokenResponse)
async def get_pairing_token(
    show_code: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """The owner can always fetch the current pairing token, e.g. to pair a
    phone from their laptop without looking at the classroom screen."""
    session = await _get_owned_live_session(db, show_code, current_user)
    return PairingTokenResponse(pairing_token=session.pairing_token)


@router.post("/sessions/{show_code}/end", status_code=status.HTTP_204_NO_CONTENT)
async def end_session(
    show_code: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    session = await _get_owned_live_session(db, show_code, current_user)
    code = session.show_code
    _end(session, datetime.now(timezone.utc))
    await db.commit()
    await registry.close_room(code, {"type": "ended"})


# --------------------------------------------------------------------------
# WebSocket
# --------------------------------------------------------------------------

_background_tasks: set[asyncio.Task] = set()


def _spawn(coro) -> None:
    task = asyncio.create_task(coro)
    _background_tasks.add(task)
    task.add_done_callback(_background_tasks.discard)


async def _save_slide(session_id: int, slide: int) -> None:
    try:
        async with async_session_maker() as db:
            await db.execute(
                update(PresentationSession)
                .where(PresentationSession.id == session_id)
                .values(current_slide=slide)
            )
            await db.commit()
    except Exception:
        logger.exception("present: failed to save slide position for session %s", session_id)


async def _reject(websocket: WebSocket, code: int, reason: str) -> None:
    try:
        await websocket.send_json({"type": "error", "code": reason})
        await websocket.close(code=code)
    except Exception:
        pass


async def _authenticate_controller(
    db: AsyncSession, session: PresentationSession, hello: dict, session_user_id: int | None = None
):
    """Returns (allowed, new_controller_key_or_None). Pairing tokens are
    single-use; the caller holds a row lock on `session`.

    The owner is recognised by the platform session cookie (dl_session), which
    the browser sends with the WebSocket handshake to /api/v1/present/ws/."""
    if session_user_id is not None and session_user_id == session.owner_id:
        return True, None

    controller_key = hello.get("controller_key")
    if isinstance(controller_key, str) and controller_key:
        return _hash_key(controller_key) in (session.controller_key_hashes or []), None

    pairing_token = hello.get("pairing_token")
    if isinstance(pairing_token, str) and pairing_token and secrets.compare_digest(
        pairing_token, session.pairing_token
    ):
        new_key = secrets.token_urlsafe(32)
        # Reassign rather than mutate: plain JSON columns don't track in-place changes.
        session.controller_key_hashes = [*(session.controller_key_hashes or []), _hash_key(new_key)][-20:]
        session.pairing_token = secrets.token_urlsafe(24)
        return True, new_key

    return False, None


async def _change_slide(room: Room, message: dict) -> None:
    kind = message["type"]
    async with room.lock:
        if kind == "next":
            target = room.current_slide + 1
        elif kind == "prev":
            target = room.current_slide - 1
        else:
            slide = message.get("slide")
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


def _unit(value) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    value = float(value)
    if not math.isfinite(value):
        return None
    return max(0.0, min(1.0, value))


async def _send_pairing_to_screens(room: Room) -> None:
    async with async_session_maker() as db:
        session = await _get_live_session(db, room.show_code)
    if session is not None:
        await room.broadcast({"type": "pairing", "pairing_token": session.pairing_token}, role=SCREEN)


@router.websocket("/ws/{show_code}")
async def present_ws(websocket: WebSocket, show_code: str):
    await websocket.accept()

    ip = _client_ip(websocket.headers, websocket.client.host if websocket.client else None)
    if _too_many_misses(ip):
        await _reject(websocket, 4429, "too_many_attempts")
        return

    try:
        hello = await asyncio.wait_for(websocket.receive_json(), timeout=HELLO_TIMEOUT_SECONDS)
    except (asyncio.TimeoutError, WebSocketDisconnect, ValueError, KeyError):
        await _reject(websocket, 4400, "bad_hello")
        return
    if not isinstance(hello, dict) or hello.get("type") != "hello" or hello.get("role") not in (SCREEN, CONTROLLER):
        await _reject(websocket, 4400, "bad_hello")
        return
    role = hello["role"]

    code = normalize_show_code(show_code)
    new_controller_key = None
    async with async_session_maker() as db:
        session = await _get_live_session(db, code, for_update=role == CONTROLLER) if code else None
        if session is None:
            _record_miss(ip)
            await _reject(websocket, 4404, "show_not_found")
            return
        if role == CONTROLLER:
            allowed, new_controller_key = await _authenticate_controller(
                db, session, hello, user_id_from_session(websocket.cookies.get(SESSION_COOKIE))
            )
            if not allowed:
                await _reject(websocket, 4403, "pairing_invalid")
                return
            await db.commit()
        presentation = await db.get(Presentation, session.presentation_id)
        session_id, owner_id, current_slide = session.id, session.owner_id, session.current_slide
        pairing_token = session.pairing_token
        slide_urls, title = _slide_urls(presentation), presentation.title

    client = Client(websocket=websocket, role=role)
    room = await registry.join(
        client,
        show_code=code,
        session_id=session_id,
        owner_id=owner_id,
        title=title,
        slide_urls=slide_urls,
        current_slide=current_slide,
    )

    try:
        welcome = {"type": "welcome", "role": role}
        if new_controller_key:
            welcome["controller_key"] = new_controller_key
        await client.send(welcome)
        await client.send(room.init_message())

        if role == SCREEN and room.count(CONTROLLER) == 0:
            await client.send({"type": "pairing", "pairing_token": pairing_token})
        if role == CONTROLLER and new_controller_key:
            await room.broadcast({"type": "paired"}, role=SCREEN)
        await room.broadcast(room.state_message(), exclude=client)

        while True:
            message = await websocket.receive_json()
            if not isinstance(message, dict):
                continue
            kind = message.get("type")

            if kind in ("next", "prev", "goto"):
                await _change_slide(room, message)
            elif kind == "laser" and role == CONTROLLER:
                x, y = _unit(message.get("x")), _unit(message.get("y"))
                if x is None or y is None:
                    continue
                room.laser = {"x": x, "y": y, "on": bool(message.get("on"))}
                await room.broadcast({"type": "laser", **room.laser}, role=SCREEN)
            elif kind == "request_pairing" and role == SCREEN:
                await _send_pairing_to_screens(room)
            elif kind == "ping":
                await client.send({"type": "pong"})
    except (WebSocketDisconnect, RuntimeError):
        pass
    except ValueError:
        # Not JSON: a broken client. Drop it rather than guess.
        try:
            await websocket.close(code=4400)
        except Exception:
            pass
    finally:
        await registry.leave(room, client)
        if role == CONTROLLER and room.count(CONTROLLER) == 0 and room.laser.get("on"):
            room.laser = {**room.laser, "on": False}
            await room.broadcast({"type": "laser", **room.laser}, role=SCREEN)
        await room.broadcast(room.state_message())
