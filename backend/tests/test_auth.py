from app.core.security import login_limiter
from tests.conftest import err


def login(client, username, password="Demo@1234"):
    return client.post("/api/v1/auth/login", json={"username": username, "password": password})


def test_login_with_email_and_roll_number(client):
    r = login(client, "student01@hmv.test")
    assert r.status_code == 200
    body = r.json()
    assert body["user"]["role"] == "STUDENT" and body["user"]["hostel_name"] == "Kirti"
    assert body["access_token"] and body["refresh_token"]
    assert login(client, "HMV24001").status_code == 200


def test_wrong_password_uses_error_format(client):
    r = login(client, "student01@hmv.test", "nope")
    assert r.status_code == 401 and err(r) == "INVALID_CREDENTIALS"


def test_lockout_after_five_wrong_passwords(client):
    for _ in range(5):
        login(client, "student02@hmv.test", "wrong")
    r = login(client, "student02@hmv.test")  # correct password, but locked
    assert r.status_code == 403 and err(r) == "ACCOUNT_LOCKED"


def test_login_rate_limit(client):
    login_limiter.limit = 3
    try:
        codes = [login(client, "student03@hmv.test", "x").status_code for _ in range(4)]
        assert codes[-1] == 429
    finally:
        login_limiter.limit = 100000


def test_refresh_rotates_and_logout_revokes(client):
    tokens = login(client, "student04@hmv.test").json()
    r = client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert r.status_code == 200
    new = r.json()
    # the old refresh token is now revoked
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    assert client.post("/api/v1/auth/logout", json={"refresh_token": new["refresh_token"]}).status_code == 200
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": new["refresh_token"]}).status_code == 401


def test_me_requires_token(client):
    r = client.get("/api/v1/auth/me")
    assert r.status_code == 401 and err(r) == "NOT_AUTHENTICATED"


def test_new_account_must_change_password(api, client):
    r = api.as_("warden.kirti").post("/students", json={
        "email": "new.girl@hmv.test", "roll_no": "HMV24999", "full_name": "Naina Test", "course": "BCA"})
    assert r.status_code == 201
    temp = r.json()["temporary_password"]
    tok = login(client, "new.girl@hmv.test", temp).json()
    assert tok["user"]["must_change_password"] is True
    h = {"Authorization": f"Bearer {tok['access_token']}"}
    blocked = client.get("/api/v1/notices", headers=h)
    assert blocked.status_code == 403 and err(blocked) == "PASSWORD_CHANGE_REQUIRED"
    weak = client.post("/api/v1/auth/change-password", headers=h,
                       json={"current_password": temp, "new_password": "short"})
    assert weak.status_code == 422
    ok = client.post("/api/v1/auth/change-password", headers=h,
                     json={"current_password": temp, "new_password": "Strong@2026"})
    assert ok.status_code == 200
    assert client.get("/api/v1/notices", headers=h).status_code == 200


def test_healthz(client):
    assert client.get("/healthz").json() == {"status": "ok"}
