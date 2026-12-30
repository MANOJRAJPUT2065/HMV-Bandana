from datetime import timedelta

from app.core.timeutil import now_utc, today_ist
from tests.conftest import err, user_id


def test_notices_scoped_by_hostel(api):
    kirti = [n["title"] for n in api.as_("student01").get("/notices").json()["items"]]
    assert "Water tank cleaning on Saturday" in kirti and "Room inspection" not in kirti
    assert kirti[0] == "Welcome back to the hostel!"  # pinned first
    w = api.as_("warden.kirti")
    assert w.post("/notices", json={"title": "Hello", "body": "Other hostel", "hostel_id": 2}).status_code == 403
    n = w.post("/notices", json={"title": "Movie night", "body": "Common room at 7",
                                 "expires_at": (now_utc() + timedelta(days=1)).isoformat()})
    assert n.status_code == 201 and n.json()["hostel_id"] == 1
    assert api.as_("warden.pragati").delete(f"/notices/{n.json()['id']}").status_code == 403
    assert w.patch(f"/notices/{n.json()['id']}", json={"pinned": True}).json()["pinned"] is True
    assert w.delete(f"/notices/{n.json()['id']}").status_code == 204
    assert api.as_("student01").post("/notices", json={"title": "x", "body": "yyy"}).status_code == 403


def test_fees(api, db):
    mine = api.as_("student01").get("/fees/me").json()
    assert len(mine) == 2 and {f["status"] for f in mine} <= {"PAID", "PENDING"}
    w = api.as_("warden.kirti")
    assert w.get("/fees").json()["total"] == 20
    r = w.post("/fees", json={"student_id": user_id(db, "student02"), "semester": "Summer 2027", "amount": 5000,
                              "due_date": str(today_ist() + timedelta(days=30))})
    assert r.status_code == 201
    assert w.post("/fees", json={"student_id": user_id(db, "student11"), "semester": "Sem X", "amount": 1,
                                 "due_date": str(today_ist())}).status_code == 403
    assert w.patch(f"/fees/{r.json()['id']}", json={"status": "PAID"}).json()["status"] == "PAID"
    assert api.as_("student01").get("/fees").status_code == 403


def test_notifications_read(api):
    api.as_("student01").post("/sos", json={"note": "test"})
    items = api.as_("warden.kirti").get("/notifications", params={"unread": True}).json()["items"]
    assert items
    r = api.as_("warden.kirti").post(f"/notifications/{items[0]['id']}/read")
    assert r.status_code == 200 and r.json()["read_at"]
    assert api.as_("warden.pragati").post(f"/notifications/{items[0]['id']}/read").status_code == 404
    assert api.as_("warden.kirti").post("/notifications/read-all").status_code == 200
    assert api.as_("warden.kirti").get("/notifications/unread-count").json()["unread"] == 0


def test_dashboard(api):
    d = api.as_("chief").get("/dashboard/summary").json()
    assert len(d["hostels"]) == 3 and d["hostels"][0]["occupied_beds"] == 9
    assert set(d["open_complaints_by_category"]) == {"ELECTRICAL", "PLUMBING", "CLEANING", "INTERNET", "FURNITURE",
                                                     "PEST", "WATER", "SAFETY"}
    assert "gym_bookings" in d["usage_this_week"]
    w = api.as_("warden.kirti").get("/dashboard/summary").json()
    assert [h["hostel_name"] for h in w["hostels"]] == ["Kirti"]
    assert api.as_("student01").get("/dashboard/summary").status_code == 403


def test_settings_and_contacts(api):
    s = api.as_("student01").get("/settings").json()
    assert s["visiting_hours"] == {"start": "10:00", "end": "18:00"} and s["hostels"][0]["curfew_time"] == "20:00"
    assert api.as_("warden.kirti").patch("/settings", json={"gym": {"capacity": 20, "trainer_name": "X Y"}}).status_code == 403
    p = api.as_("chief").patch("/settings", json={"hostels": [{"hostel_id": 1, "curfew_time": "21:00"}]})
    assert p.json()["hostels"][0]["curfew_time"] == "21:00"
    bad = api.as_("chief").patch("/settings", json={"visiting_hours": {"start": "18:00", "end": "10:00"}})
    assert err(bad) == "INVALID_TIME_RANGE"
    contacts = api.as_("student01").get("/emergency-contacts").json()
    phones = {c["phone"] for c in contacts}
    assert {"112", "181"} <= phones
    assert all(c["hostel_id"] in (None, 1) for c in contacts)
    c = api.as_("chief").post("/emergency-contacts", json={"name": "Police PCR", "label": "Police", "phone": "100"})
    assert c.status_code == 201
    assert api.as_("student01").post("/emergency-contacts", json={"name": "a b", "label": "cc", "phone": "1"}).status_code == 403


def test_pagination_shape_and_validation_error(api):
    r = api.as_("chief").get("/students", params={"page": 2, "page_size": 5}).json()
    assert set(r) == {"items", "total", "page", "page_size"} and r["page"] == 2 and len(r["items"]) == 5
    assert r["total"] == 30
    bad = api.as_("chief").get("/students", params={"page_size": 1000})
    assert bad.status_code == 422 and err(bad) == "VALIDATION_ERROR" and "page_size" in bad.json()["error"]["fields"]
