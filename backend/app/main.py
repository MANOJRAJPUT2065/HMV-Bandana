import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import install_error_handlers
from app.core.ws import hub
from app.routers import (attendance, auth, cafe, complaints, dashboard, fees, gym, library, medical, mess, notices,
                         notifications, outpasses, reports, rooms, settings as settings_router, sos, students, visits,
                         ws)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

DESCRIPTION = """Backend for **HMV Hostel Hub**, the girls' hostel app for Hans Raj Mahila Maha Vidyalaya, Jalandhar.

Student project · not an official HMV system. All errors use
`{"error": {"code", "message", "fields"}}`; all lists use `{"items", "total", "page", "page_size"}`.
"""


@asynccontextmanager
async def lifespan(_: FastAPI):
    hub.loop = asyncio.get_running_loop()
    scheduler = None
    if settings.scheduler_enabled:
        from app.services.jobs import start_scheduler
        scheduler = start_scheduler()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


app = FastAPI(title="HMV Hostel Hub API", version="1.0.0", description=DESCRIPTION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.frontend_origin.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
install_error_handlers(app)

api = APIRouter(prefix="/api/v1")
for module in (auth, students, rooms, outpasses, attendance, visits, sos, reports, complaints, mess, gym, cafe,
               library, medical, notices, fees, notifications, dashboard, settings_router):
    api.include_router(module.router)
app.include_router(api)
app.include_router(ws.router)


@app.get("/healthz", tags=["Health"])
@app.get("/api/v1/healthz", tags=["Health"], include_in_schema=False)
def healthz():
    return {"status": "ok"}
