from datetime import time, timedelta

import jwt
from sqlalchemy import select

from app.core.config import settings
from app.core.timeutil import ist_at, now_utc, today_ist
from app.models import GateLog, MessageLog, Outpass
from app.services.jobs import mark_late, safe_return_reminders
from tests.conftest import err, user_id


def iso(dt):
    return dt.isoformat()


def home_body(start, end):
    return {"type": "HOME", "start_at": iso(start), "end_at": iso(end), "destination": "Home, Jalandhar Cantt",
            "reason": "Weekend"}


def approved_home(api, student="student04", start=None, end=None):
    start = start or now_utc() + timedelta(minutes=2)
    end = end or now_utc() + timedelta(days=1)
    r = api.as_(student).post("/outpasses", json=home_body(start, end))
    assert r.status_code == 201, r.text
    oid = r.json()["id"]
    assert api.as_("warden.kirti").post(f"/outpasses/{oid}/guardian-confirm").status_code == 200
    d = api.as_("warden.kirti").patch(f"/outpasses/{oid}/decision", json={"decision": "APPROVE"})
    assert d.status_code == 200 and d.json()["status"] == "APPROVED"
    return oid


def test_overlapping_outpass_blocked(api):
    tmrw = today_ist() + timedelta(days=10)
    a = api.as_("student05").post("/outpasses", json=home_body(ist_at(tmrw, time(9)), ist_at(tmrw + timedelta(days=2), time(18))))
    assert a.status_code == 201
    b = api.as_("student05").post("/outpasses", json=home_body(ist_at(tmrw + timedelta(days=1), time(9)),
                                                               ist_at(tmrw + timedelta(days=3), time(18))))
    assert b.status_code == 409 and err(b) == "OUTPASS_OVERLAP"
    assert b.json()["error"]["message"] == "You already have an active outpass for these dates."
    # after cancelling, the same dates are free again
    assert api.as_("student05").post(f"/outpasses/{a.json()['id']}/cancel").status_code == 200
    assert api.as_("student05").post("/outpasses", json=home_body(ist_at(tmrw + timedelta(days=1), time(9)),
                                                                  ist_at(tmrw + timedelta(days=3), time(18)))).status_code == 201


def test_time_rules(api):
    tmrw = today_ist() + timedelta(days=1)
    bad = api.as_("student05").post("/outpasses", json={**home_body(ist_at(tmrw, time(18)), ist_at(tmrw, time(9)))})
    assert bad.status_code == 422 and err(bad) == "INVALID_TIME_RANGE"
    late = api.as_("student05").post("/outpasses", json={"type": "LOCAL", "start_at": iso(ist_at(tmrw, time(18))),
                                                         "end_at": iso(ist_at(tmrw, time(21))), "destination": "Mall"})
    assert late.status_code == 400 and err(late) == "OUTPASS_AFTER_CURFEW"
    ok = api.as_("student05").post("/outpasses", json={"type": "LOCAL", "start_at": "%sT15:00:00" % tmrw,
                                                       "end_at": "%sT19:30:00" % tmrw, "destination": "Mall"})
    assert ok.status_code == 201  # naive times are read as Asia/Kolkata
    assert ok.json()["end_at"].endswith("+05:30")


def test_home_needs_guardian_confirmation_and_sms(api, db):
    start = now_utc() + timedelta(days=2)
    r = api.as_("student06").post("/outpasses", json=home_body(start, start + timedelta(days=1)))
    oid = r.json()["id"]
    no = api.as_("warden.kirti").patch(f"/outpasses/{oid}/decision", json={"decision": "APPROVE"})
    assert no.status_code == 400 and err(no) == "GUARDIAN_NOT_CONFIRMED"
    assert api.as_("warden.pragati").post(f"/outpasses/{oid}/guardian-confirm").status_code == 403
    api.as_("warden.kirti").post(f"/outpasses/{oid}/guardian-confirm")
    assert db.scalar(select(MessageLog).where(MessageLog.channel == "SMS")) is not None
    assert api.as_("warden.kirti").patch(f"/outpasses/{oid}/decision",
                                         json={"decision": "APPROVE"}).json()["status"] == "APPROVED"


def test_qr_scan_out_and_in_and_reuse_blocked(api, db):
    oid = approved_home(api)
    t1 = api.as_("student04").get(f"/outpasses/{oid}/qr").json()
    assert t1["token"] and t1["expires_at"]
    out = api.as_("guard.kirti").post("/gate/scan", json={"token": t1["token"], "direction": "OUT"}).json()
    assert out["result"] == "ALLOWED" and out["student"]["full_name"]
    reuse = api.as_("guard.kirti").post("/gate/scan", json={"token": t1["token"], "direction": "IN"}).json()
    assert reuse == {**reuse, "result": "DENIED", "reason": "TOKEN_ALREADY_USED"}
    t2 = api.as_("student04").get(f"/outpasses/{oid}/qr").json()
    back = api.as_("guard.kirti").post("/gate/scan", json={"token": t2["token"], "direction": "IN"}).json()
    assert back["result"] == "ALLOWED"
    assert db.get(Outpass, oid).status == "RETURNED"
    logs = api.as_("guard.kirti").get("/gate/logs").json()
    assert logs["total"] == 3


def test_gate_denials(api, db):
    oid = approved_home(api)
    tok = api.as_("student04").get(f"/outpasses/{oid}/qr").json()["token"]
    wrong = api.as_("guard.pragati").post("/gate/scan", json={"token": tok, "direction": "OUT"}).json()
    assert wrong["result"] == "DENIED" and wrong["reason"] == "WRONG_HOSTEL"
    expired = jwt.encode({"op": oid, "h": 1, "jti": "x", "typ": "qr", "exp": now_utc() - timedelta(seconds=5)},
                         settings.qr_secret, algorithm="HS256")
    r = api.as_("guard.kirti").post("/gate/scan", json={"token": expired, "direction": "OUT"}).json()
    assert r["reason"] == "TOKEN_EXPIRED"
    forged = jwt.encode({"op": oid, "h": 1, "jti": "y", "typ": "qr", "exp": now_utc() + timedelta(seconds=30)},
                        "not-the-secret-not-the-secret-not-the-secret", algorithm="HS256")
    assert api.as_("guard.kirti").post("/gate/scan", json={"token": forged, "direction": "OUT"}).json()["reason"] \
        == "INVALID_TOKEN"
    not_out = api.as_("guard.kirti").post("/gate/scan", json={"token": tok, "direction": "IN"}).json()
    assert not_out["reason"] == "NOT_OUT"
    # future outpass: outside the time window
    fut = approved_home(api, "student05", now_utc() + timedelta(days=3), now_utc() + timedelta(days=4))
    ftok = api.as_("student05").get(f"/outpasses/{fut}/qr").json()["token"]
    assert api.as_("guard.kirti").post("/gate/scan", json={"token": ftok, "direction": "OUT"}).json()["reason"] \
        == "OUTSIDE_TIME_WINDOW"
    # pending outpass has no QR
    p = api.as_("student06").post("/outpasses", json=home_body(now_utc() + timedelta(days=5),
                                                               now_utc() + timedelta(days=6))).json()
    q = api.as_("student06").get(f"/outpasses/{p['id']}/qr")
    assert q.status_code == 400 and err(q) == "NOT_APPROVED"
    denied = db.scalars(select(GateLog).where(GateLog.result == "DENIED")).all()
    assert len(denied) >= 5


def test_late_job_and_on_my_way(api, db):
    oid = approved_home(api)
    tok = api.as_("student04").get(f"/outpasses/{oid}/qr").json()["token"]
    api.as_("guard.kirti").post("/gate/scan", json={"token": tok, "direction": "OUT"})
    op = db.get(Outpass, oid)
    op.end_at = now_utc() - timedelta(minutes=1)
    db.commit()
    assert safe_return_reminders(db) == 1
    assert mark_late(db) == 1
    db.refresh(op)
    assert op.status == "LATE"
    notes = api.as_("warden.kirti").get("/notifications").json()["items"]
    assert any(n["type"] == "OUTPASS_LATE" for n in notes)
    r = api.as_("student04").post(f"/outpasses/{oid}/on-my-way", json={"eta": iso(now_utc() + timedelta(minutes=20))})
    assert r.status_code == 200 and r.json()["eta"]
    assert any(n["type"] == "OUTPASS_ON_MY_WAY" for n in api.as_("warden.kirti").get("/notifications").json()["items"])


def test_cancel_only_pending_or_approved(api, db):
    oid = approved_home(api)
    assert api.as_("student05").post(f"/outpasses/{oid}/cancel").status_code == 403  # not hers
    tok = api.as_("student04").get(f"/outpasses/{oid}/qr").json()["token"]
    api.as_("guard.kirti").post("/gate/scan", json={"token": tok, "direction": "OUT"})
    r = api.as_("student04").post(f"/outpasses/{oid}/cancel")
    assert r.status_code == 400 and err(r) == "INVALID_STATUS"


def test_roll_call_auto_on_leave_and_absent_alert(api, db):
    oid = approved_home(api)  # student04 approved and leaving now
    tok = api.as_("student04").get(f"/outpasses/{oid}/qr").json()["token"]
    api.as_("guard.kirti").post("/gate/scan", json={"token": tok, "direction": "OUT"})
    rows = api.as_("warden.kirti").get("/attendance").json()
    s4 = next(r for r in rows if r["student"]["id"] == user_id(db, "student04"))
    assert s4["status"] == "ON_LEAVE" and s4["has_active_outpass"]
    entries = [{"student_id": user_id(db, "student04"), "status": "PRESENT"},
               {"student_id": user_id(db, "student05"), "status": "ABSENT"},
               {"student_id": user_id(db, "student06"), "status": "PRESENT"}]
    r = api.as_("warden.kirti").post("/attendance", json={"date": str(today_ist()), "entries": entries})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["on_leave"] == 1 and body["absent_alerts"] == 1
    assert any(n["type"] == "ROLL_CALL_ABSENT" for n in api.as_("chief").get("/notifications").json()["items"])
    cross = api.as_("warden.pragati").post("/attendance", json={"date": str(today_ist()), "entries": entries})
    assert cross.status_code == 400
