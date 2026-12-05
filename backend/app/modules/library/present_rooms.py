"""
In-memory registry of live classroom shows ("rooms"), one per show_code.

A room holds the open WebSockets of a show - classroom screens and paired
phones - plus state that changes too often to write to the database (the
laser pointer). It is created when the first socket of a show connects and
dropped when the last one leaves.

This works because the backend is a single uvicorn process. Running several
workers would split one show's sockets across processes that can't see each
other; that would need a shared broker (e.g. Redis pub/sub) in place of this
module.
"""
import asyncio
import logging
from dataclasses import dataclass, field

from fastapi import WebSocket

logger = logging.getLogger(__name__)

SCREEN = "screen"
CONTROLLER = "controller"


@dataclass(eq=False)
class Client:
    websocket: WebSocket
    role: str  # SCREEN | CONTROLLER

    async def send(self, message: dict) -> bool:
        try:
            await self.websocket.send_json(message)
            return True
        except Exception:
            # The socket is closing or already gone; its own handler will
            # call Room.leave() when its receive loop ends.
            return False


@dataclass(eq=False)
class Room:
    show_code: str
    session_id: int
    owner_id: int
    title: str
    slide_urls: list[str]
    current_slide: int
    clients: set[Client] = field(default_factory=set)
    laser: dict = field(default_factory=lambda: {"x": 0.5, "y": 0.5, "on": False})
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def slide_count(self) -> int:
        return len(self.slide_urls)

    def count(self, role: str) -> int:
        return sum(1 for c in self.clients if c.role == role)

    def state_message(self) -> dict:
        return {
            "type": "state",
            "slide": self.current_slide,
            "slide_count": self.slide_count,
            "screens": self.count(SCREEN),
            "controllers": self.count(CONTROLLER),
        }

    def init_message(self) -> dict:
        return {
            "type": "init",
            "show_code": self.show_code,
            "title": self.title,
            "slide_urls": self.slide_urls,
            **{k: v for k, v in self.state_message().items() if k != "type"},
            "laser": self.laser,
        }

    async def broadcast(self, message: dict, role: str | None = None, exclude: Client | None = None) -> None:
        targets = [c for c in self.clients if (role is None or c.role == role) and c is not exclude]
        if targets:
            await asyncio.gather(*(c.send(message) for c in targets))

    def clamp_slide(self, slide: int) -> int:
        return max(0, min(slide, self.slide_count - 1)) if self.slide_count else 0


class RoomRegistry:
    def __init__(self) -> None:
        self._rooms: dict[str, Room] = {}
        self._lock = asyncio.Lock()

    def get(self, show_code: str) -> Room | None:
        return self._rooms.get(show_code)

    async def join(self, client: Client, *, show_code: str, session_id: int, owner_id: int,
                   title: str, slide_urls: list[str], current_slide: int) -> Room:
        async with self._lock:
            room = self._rooms.get(show_code)
            # A different session_id under the same code means the old show
            # ended and the code was reused; never mix their sockets.
            if room is None or room.session_id != session_id:
                room = Room(
                    show_code=show_code,
                    session_id=session_id,
                    owner_id=owner_id,
                    title=title,
                    slide_urls=slide_urls,
                    current_slide=current_slide,
                )
                room.current_slide = room.clamp_slide(current_slide)
                self._rooms[show_code] = room
            room.clients.add(client)
            return room

    async def leave(self, room: Room, client: Client) -> None:
        async with self._lock:
            room.clients.discard(client)
            if not room.clients and self._rooms.get(room.show_code) is room:
                del self._rooms[room.show_code]

    async def close_room(self, show_code: str, message: dict) -> None:
        """Tell every socket of a show that it ended, then disconnect them."""
        async with self._lock:
            room = self._rooms.pop(show_code, None)
        if room is None:
            return
        await room.broadcast(message)
        for client in list(room.clients):
            try:
                await client.websocket.close(code=4410)
            except Exception:
                pass


registry = RoomRegistry()
