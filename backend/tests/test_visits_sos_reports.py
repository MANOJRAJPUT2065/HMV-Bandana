from datetime import time, timedelta

from sqlalchemy import select

from app.core.timeutil import ist_at, now_utc, today_ist
from app.core.ws import AlertHub, Conn
from app.models import GateLog, Guardian, SOSAlert, Visit
from app.services.jobs import escalate_sos
from tests.conftest import err, user_id


def _guardian(db, student):
    return db.scalar(select(Guardian).where(Guardian.student_id == user_id(db, student)))


def test_visit_flow_with_code(api, db):
    g = _guardian(db, "student01")
    when = ist_at(today_ist() + timedelta(days=1), time(11))
    r = api.as_("student01").post("/visits", json={"guardian_id": g.id, "scheduled_at": when.isoformat()})
    assert r.status_code == 201
    vid = r.json()["id"]
    late = api.as_("student01").post("/visits", json={"guardian_id": g.id, "scheduled_at":
                                                      ist_at(today_ist() + timedelta(days=1), time(19)).isoformat()})
    assert err(late) == "OUTSIDE_VISITING_HOURS"
    other = _guardian(db, "student02")
    assert err(api.as_("student01").post("/visits", json={"guardian_id": other.id,
                                                          "scheduled_at": when.isoformat()})) == "NOT_APPROVED_GUARDIAN"
    w = api.as_("warden.kirti").patch(f"/visits/{vid}", json={"status": "APPROVED"})
    assert w.status_code == 200 and w.json()["visit_code"] is None  # only the student sees the code
    code = api.as_("student01").get("/visits").json()["items"][0]["visit_code"]
    assert len(code) == 6 and code.isdigit()
    # wrong day -> refused and logged
    r = api.as_("guard.kirti").post("/visits/check-in", json={"visit_code": code})
    assert r.status_code == 400 and err(r) == "WRONG_DATE"
    # move the visit to now, open the hours, then check in/out
    v = db.get(Visit, vid)
    v.scheduled_at = now_utc()
    db.commit()
    api.as_("chief").patch("/settings", json={"visiting_hours": {"start": "00:00", "end": "23:59"}})
    assert api.as_("guard.pragati").post("/visits/check-in", json={"visit_code": code}).status_code == 400
    ci = api.as_("guard.kirti").post("/visits/check-in", json={"visit_code": code})
    assert ci.status_code == 200 and ci.json()["status"] == "CHECKED_IN"
    co = api.as_("guard.kirti").post(f"/visits/{vid}/check-out")
    assert co.json()["status"] == "CHECKED_OUT"
    bad = api.as_("guard.kirti").post("/visits/check-in", json={"visit_code": "000000"})
    assert err(bad) == "VISIT_CODE_INVALID"
    refusals = db.scalars(select(GateLog).where(GateLog.kind == "VISIT", GateLog.result == "DENIED")).all()
    assert len(refusals) >= 3


def test_sos_flow_scoping_and_escalation(api, db):
    r = api.as_("student01").post("/sos", json={"note": "Someone outside my window"})
    assert r.status_code == 201
    sos = r.json()
    assert sos["status"] == "OPEN" and sos["room_label"]
    assert api.as_("warden.kirti").get("/sos", params={"status": "OPEN"}).json()["total"] == 1
    assert api.as_("guard.kirti").get("/sos").json()["total"] == 1
    assert api.as_("warden.pragati").get("/sos").json()["total"] == 0
    assert api.as_("chief").get("/sos").json()["total"] == 1
    assert api.as_("warden.pragati").patch(f"/sos/{sos['id']}", json={"status": "ACKNOWLEDGED"}).status_code == 403
    assert api.as_("cafe").get("/sos").status_code == 403
    # escalation after 2 minutes without acknowledgement
    a = db.get(SOSAlert, sos["id"])
    a.created_at = now_utc() - timedelta(minutes=3)
    db.commit()
    assert escalate_sos(db) == 1
    assert any(n["type"] == "SOS_ESCALATED" for n in api.as_("chief").get("/notifications").json()["items"])
    ack = api.as_("guard.kirti").patch(f"/sos/{sos['id']}", json={"status": "ACKNOWLEDGED", "note": "On my way"})
    assert ack.json()["status"] == "ACKNOWLEDGED" and ack.json()["acknowledged_by"]
    res = api.as_("warden.kirti").patch(f"/sos/{sos['id']}", json={"status": "RESOLVED", "note": "Checked, safe"})
    assert res.json()["status"] == "RESOLVED" and res.json()["resolve_note"] == "Checked, safe"
    again = api.as_("warden.kirti").patch(f"/sos/{sos['id']}", json={"status": "ACKNOWLEDGED"})
    assert err(again) == "INVALID_STATUS"


def test_websocket_delivers_sos_to_same_hostel(api, client):
    token = api.token("warden.kirti")
    with client.websocket_connect(f"/ws/alerts?token={token}") as ws:
        assert ws.receive_json()["type"] == "CONNECTED"
        api.as_("student02").post("/sos", json={"note": "help"})
        event = ws.receive_json()
        assert event["type"] == "SOS_NEW" and event["data"]["hostel_id"] == 1


def test_websocket_rejects_students_and_bad_tokens(api, client):
    import pytest
    from starlette.websockets import WebSocketDisconnect
    for tok in (api.token("student01"), "garbage"):
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/ws/alerts?token={tok}") as ws:
                ws.receive_json()


def test_alert_hub_scope():
    hub = AlertHub()
    kirti_w = Conn(ws=None, user_id=1, role="WARDEN", hostel_id=1)
    pragati_g = Conn(ws=None, user_id=2, role="GUARD", hostel_id=2)
    chief = Conn(ws=None, user_id=3, role="CHIEF_WARDEN", hostel_id=None)
    roles = ("WARDEN", "GUARD")
    assert hub.allowed(kirti_w, 1, roles) and hub.allowed(chief, 1, roles)
    assert not hub.allowed(pragati_g, 1, roles)


def test_confidential_report_hidden_from_wardens(api, db):
    r = api.as_("student03").post("/reports", json={"category": "RAGGING", "description": "Seniors forcing juniors at night",
                                                    "anonymous": True})
    assert r.status_code == 201
    named = api.as_("student04").post("/reports", json={"category": "HARASSMENT",
                                                        "description": "Repeated calls from an unknown man"})
    assert named.status_code == 201
    for who in ("warden.kirti", "guard.kirti", "counsellor", "student03"):
        g = api.as_(who).get("/reports")
        assert g.status_code == 403, who
    items = api.as_("chief").get("/reports").json()["items"]
    assert len(items) == 2
    anon = next(i for i in items if i["anonymous"])
    assert anon["student"] is None and anon["hostel_id"] is None
    assert next(i for i in items if not i["anonymous"])["student"]["id"] == user_id(db, "student04")
    assert not any(n["type"] == "CONFIDENTIAL_REPORT" for n in api.as_("warden.kirti").get("/notifications").json()["items"])
