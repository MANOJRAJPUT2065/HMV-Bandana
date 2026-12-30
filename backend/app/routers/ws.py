from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.database import SessionLocal
from app.core.dependencies import user_from_token
from app.core.errors import AppError
from app.core.ws import Conn, hub
from app.models.enums import Role

router = APIRouter()
ALLOWED = (Role.WARDEN, Role.GUARD, Role.CHIEF_WARDEN)


@router.websocket("/ws/alerts")
async def alerts(ws: WebSocket, token: str = ""):
    """Live SOS_NEW / SOS_UPDATED / OUTPASS_LATE events, only for the hostels the user may see."""
    db = SessionLocal()
    try:
        user = user_from_token(db, token)
        info = (user.id, user.role, user.hostel_id)
    except AppError:
        await ws.close(code=4401)
        return
    finally:
        db.close()
    if info[1] not in ALLOWED:
        await ws.close(code=4403)
        return
    await ws.accept()
    conn = Conn(ws=ws, user_id=info[0], role=info[1], hostel_id=info[2])
    hub.add(conn)
    await ws.send_json({"type": "CONNECTED", "data": {"user_id": info[0], "role": info[1], "hostel_id": info[2]}})
    try:
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"type": "PONG", "data": {}})
    except WebSocketDisconnect:
        pass
    finally:
        hub.remove(conn)
