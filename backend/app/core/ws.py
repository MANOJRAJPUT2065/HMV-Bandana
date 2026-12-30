"""WebSocket hub for live alerts. Events go only to users allowed to see the hostel."""
import asyncio
import logging
from dataclasses import dataclass

from fastapi import WebSocket

from app.models.enums import Role

log = logging.getLogger("hmv.ws")


@dataclass(eq=False)
class Conn:
    ws: WebSocket
    user_id: int
    role: str
    hostel_id: int | None


class AlertHub:
    def __init__(self):
        self.conns: set[Conn] = set()
        self.loop: asyncio.AbstractEventLoop | None = None

    def add(self, conn: Conn) -> None:
        self.conns.add(conn)

    def remove(self, conn: Conn) -> None:
        self.conns.discard(conn)

    @staticmethod
    def allowed(conn: Conn, hostel_id: int, roles: tuple[str, ...]) -> bool:
        if conn.role == Role.CHIEF_WARDEN:
            return True
        return conn.role in roles and conn.hostel_id == hostel_id

    async def _send(self, event: dict, hostel_id: int, roles: tuple[str, ...]) -> None:
        for conn in list(self.conns):
            if self.allowed(conn, hostel_id, roles):
                try:
                    await conn.ws.send_json(event)
                except Exception:  # noqa: BLE001 - drop broken sockets
                    self.remove(conn)

    def publish(self, type_: str, data: dict, hostel_id: int, roles: tuple[str, ...] = (Role.WARDEN, Role.GUARD)) -> None:
        """Thread-safe: callable from sync routes and the scheduler."""
        if not self.loop or self.loop.is_closed():
            return
        event = {"type": type_, "data": data}
        try:
            asyncio.run_coroutine_threadsafe(self._send(event, hostel_id, roles), self.loop)
        except RuntimeError:
            log.warning("Could not publish %s", type_)


hub = AlertHub()
