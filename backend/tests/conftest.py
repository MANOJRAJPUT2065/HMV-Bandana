import os
import shutil
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="hmv-tests-"))
os.environ.update({
    "DATABASE_URL": f"sqlite:///{(_TMP / 'test.db').as_posix()}",
    "SCHEDULER_ENABLED": "false",
    "BCRYPT_ROUNDS": "4",
    "LOGIN_RATE_LIMIT_PER_MINUTE": "100000",
    "UPLOAD_DIR": str(_TMP / "uploads"),
})

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.database import SessionLocal, engine  # noqa: E402
from app.core.security import login_limiter  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base, User  # noqa: E402
from seed import seed  # noqa: E402

TEMPLATE = _TMP / "template.db"
DB_FILE = _TMP / "test.db"
PASSWORD = "Demo@1234"


@pytest.fixture(scope="session", autouse=True)
def _template_db():
    tmpl = create_engine(f"sqlite:///{TEMPLATE.as_posix()}")
    Base.metadata.create_all(tmpl)
    with Session(tmpl) as s:
        seed(s)
    tmpl.dispose()
    yield
    engine.dispose()
    shutil.rmtree(_TMP, ignore_errors=True)


@pytest.fixture(autouse=True)
def fresh_db(_template_db):
    engine.dispose()
    shutil.copyfile(TEMPLATE, DB_FILE)
    login_limiter.reset()
    yield


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


class Api:
    """Small helper: api.as_("student01").get("/outpasses")"""

    def __init__(self, client: TestClient):
        self.client = client
        self._tokens: dict[str, str] = {}

    def token(self, who: str) -> str:
        if who not in self._tokens:
            email = who if "@" in who else f"{who}@hmv.test"
            r = self.client.post("/api/v1/auth/login", json={"username": email, "password": PASSWORD})
            assert r.status_code == 200, r.text
            self._tokens[who] = r.json()["access_token"]
        return self._tokens[who]

    def as_(self, who: str) -> "_As":
        return _As(self.client, {"Authorization": f"Bearer {self.token(who)}"})


class _As:
    def __init__(self, client, headers):
        self.client, self.headers = client, headers

    def __getattr__(self, method):
        def call(path, **kw):
            kw.setdefault("headers", {}).update(self.headers)
            return getattr(self.client, method)(f"/api/v1{path}", **kw)
        return call


@pytest.fixture
def api(client):
    return Api(client)


def user_id(db, email: str) -> int:
    if "@" not in email:
        email = f"{email}@hmv.test"
    return db.scalar(select(User.id).where(User.email == email))


def err(r) -> str:
    body = r.json()
    assert set(body["error"]) == {"code", "message", "fields"}, body
    return body["error"]["code"]
