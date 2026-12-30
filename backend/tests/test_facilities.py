from datetime import timedelta

from sqlalchemy import select

from app.core.timeutil import now_utc, today_ist
from app.models import BookIssue, Complaint, GymBooking, Outpass, User
from app.routers.gym import ensure_slots
from app.services.jobs import library_fines, overdue_complaints
from app.services.library_rules import fine_for
from tests.conftest import err, user_id

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 100


# ---------------- complaints ----------------
def test_complaint_with_photo_priority_and_flow(api, db):
    r = api.as_("student01").post("/complaints", data={"category": "WATER", "description": "No water on floor 1"},
                                  files={"photo": ("leak.png", PNG, "image/png")})
    assert r.status_code == 201, r.text
    c = r.json()
    assert c["priority"] == "HIGH" and c["has_photo"]
    assert api.as_("student01").get(f"/complaints/{c['id']}/photo").status_code == 200
    assert api.as_("student02").get(f"/complaints/{c['id']}/photo").status_code == 403
    plain = api.as_("student01").post("/complaints", data={"category": "PEST", "description": "Ants in the room"})
    assert plain.json()["priority"] == "MEDIUM"
    maint = user_id(db, "maintenance")
    assert api.as_("warden.pragati").patch(f"/complaints/{c['id']}", json={"assigned_to": maint}).status_code == 403
    a = api.as_("warden.kirti").patch(f"/complaints/{c['id']}", json={"assigned_to": maint})
    assert a.status_code == 200 and a.json()["assignee"]["id"] == maint
    m = api.as_("maintenance")
    assert m.patch(f"/complaints/{c['id']}", json={"status": "CLOSED"}).status_code == 403  # only warden closes
    assert m.patch(f"/complaints/{c['id']}", json={"status": "IN_PROGRESS"}).json()["status"] == "IN_PROGRESS"
    assert m.patch(f"/complaints/{c['id']}", json={"status": "RESOLVED"}).json()["status"] == "RESOLVED"
    re = api.as_("student01").post(f"/complaints/{c['id']}/reopen")
    assert re.status_code == 200 and re.json()["status"] == "REOPENED"


def test_complaint_upload_checks(api):
    bad_type = api.as_("student01").post("/complaints", data={"category": "CLEANING", "description": "Dusty room"},
                                         files={"photo": ("x.gif", b"GIF89a....", "image/gif")})
    assert bad_type.status_code == 400 and err(bad_type) == "INVALID_FILE_TYPE"
    fake = api.as_("student01").post("/complaints", data={"category": "CLEANING", "description": "Dusty room"},
                                     files={"photo": ("x.png", b"not really a png", "image/png")})
    assert err(fake) == "INVALID_FILE_TYPE"
    big = api.as_("student01").post("/complaints", data={"category": "CLEANING", "description": "Dusty room"},
                                    files={"photo": ("x.png", PNG + b"\x00" * (2 * 1024 * 1024), "image/png")})
    assert big.status_code == 400 and err(big) == "FILE_TOO_LARGE"


def test_reopen_window_and_overdue(api, db):
    c = api.as_("student01").post("/complaints", data={"category": "FURNITURE", "description": "Broken chair"}).json()
    row = db.get(Complaint, c["id"])
    row.status, row.resolved_at = "RESOLVED", now_utc() - timedelta(hours=49)
    db.commit()
    r = api.as_("student01").post(f"/complaints/{c['id']}/reopen")
    assert r.status_code == 400 and err(r) == "REOPEN_WINDOW_EXPIRED"
    old = api.as_("student02").post("/complaints", data={"category": "INTERNET", "description": "No wifi"}).json()
    row = db.get(Complaint, old["id"])
    row.created_at = now_utc() - timedelta(hours=50)
    db.commit()
    assert api.as_("warden.kirti").get(f"/complaints/{old['id']}").json()["is_overdue"] is True
    assert overdue_complaints(db) >= 1
    overdue = api.as_("warden.kirti").get("/complaints", params={"overdue": True}).json()
    assert any(i["id"] == old["id"] for i in overdue["items"])


# ---------------- mess ----------------
def test_mess_menu_feedback_diet_and_headcount(api, db):
    menu = api.as_("student01").get("/mess/menu").json()
    assert len(menu["days"]) == 7 and menu["days"][0]["breakfast"]
    put = api.as_("mess").put("/mess/menu", json={"hostel_id": 1, "week_start": menu["week_start"], "days": [
        {"day_of_week": 0, "breakfast": "Dosa", "lunch": "Rajma", "snacks": "Tea", "dinner": "Paneer"}]})
    assert put.status_code == 200 and put.json()["days"][0]["breakfast"] == "Dosa"
    assert api.as_("student01").put("/mess/menu", json={"hostel_id": 1, "week_start": menu["week_start"],
                                                        "days": [{"day_of_week": 0}]}).status_code == 403
    fb = {"date": str(today_ist()), "meal": "LUNCH", "rating": 4, "comment": "Good dal"}
    assert api.as_("student01").post("/mess/feedback", json=fb).status_code == 201
    dup = api.as_("student01").post("/mess/feedback", json=fb)
    assert dup.status_code == 409 and err(dup) == "FEEDBACK_EXISTS"
    assert api.as_("student01").post("/mess/feedback", json={**fb, "rating": 6}).status_code == 422
    d = api.as_("student01").post("/mess/diet-requests", json={"diet_type": "JAIN", "details": "No root vegetables"})
    assert d.status_code == 201
    assert api.as_("warden.kirti").patch(f"/mess/diet-requests/{d.json()['id']}",
                                         json={"decision": "APPROVE"}).status_code == 403
    ok = api.as_("mess").patch(f"/mess/diet-requests/{d.json()['id']}", json={"decision": "APPROVE"})
    assert ok.json()["status"] == "APPROVED"
    # a student who is out is marked off for meals
    before = api.as_("mess").get("/mess/headcount", params={"hostel_id": 1}).json()
    db.add(Outpass(student_id=user_id(db, "student07"), hostel_id=1, type="HOME", status="OUT",
                   start_at=now_utc() - timedelta(days=1), end_at=now_utc() + timedelta(days=2), destination="Home"))
    db.commit()
    after = api.as_("mess").get("/mess/headcount", params={"hostel_id": 1}).json()
    assert after["meals"][3]["off"] == before["meals"][3]["off"] + 1


# ---------------- gym ----------------
def _tomorrow_slots(api):
    return api.as_("student01").get("/gym/slots", params={"date": str(today_ist() + timedelta(days=1))}).json()


def test_gym_daily_limit_capacity_and_cancel(api, db):
    slots = _tomorrow_slots(api)
    assert len(slots) == 5 and slots[0]["capacity"] == 15 and slots[0]["trainer_name"]
    b = api.as_("student01").post("/gym/bookings", json={"slot_id": slots[0]["id"]})
    assert b.status_code == 201
    second = api.as_("student01").post("/gym/bookings", json={"slot_id": slots[1]["id"]})
    assert second.status_code == 409 and err(second) == "GYM_DAILY_LIMIT"
    assert api.as_("student01").delete(f"/gym/bookings/{b.json()['id']}").json()["status"] == "CANCELLED"
    assert api.as_("student01").post("/gym/bookings", json={"slot_id": slots[1]["id"]}).status_code == 201
    # capacity
    from app.models import GymSlot
    slot = db.get(GymSlot, slots[2]["id"])
    slot.capacity = 1
    db.commit()
    assert api.as_("student02").post("/gym/bookings", json={"slot_id": slot.id}).status_code == 201
    full = api.as_("student03").post("/gym/bookings", json={"slot_id": slot.id})
    assert full.status_code == 409 and err(full) == "SLOT_FULL"


def test_gym_three_no_shows_block_bookings(api, db):
    sid = user_id(db, "student05")
    for days_ago in (3, 2, 1):
        slot = ensure_slots(db, today_ist() - timedelta(days=days_ago))[0]
        bk = GymBooking(slot_id=slot.id, student_id=sid, date=slot.date)
        db.add(bk)
        db.commit()
        r = api.as_("gym").patch(f"/gym/bookings/{bk.id}/attendance", json={"status": "ABSENT"})
        assert r.status_code == 200 and r.json()["status"] == "NO_SHOW"
    blocked = api.as_("student05").post("/gym/bookings", json={"slot_id": _tomorrow_slots(api)[0]["id"]})
    assert blocked.status_code == 403 and err(blocked) == "GYM_BLOCKED"


# ---------------- cafe ----------------
def test_cafe_orders_limits_and_status_flow(api):
    menu = api.as_("student01").get("/cafe/menu").json()
    chai = next(i for i in menu if i["name"] == "Masala Chai")
    unavailable = next(i for i in menu if not i["available"])
    r = api.as_("student01").post("/cafe/orders", json={"items": [{"item_id": unavailable["id"], "qty": 1}]})
    assert r.status_code == 400 and err(r) == "ITEM_UNAVAILABLE" and unavailable["name"] in r.json()["error"]["message"]
    o1 = api.as_("student01").post("/cafe/orders", json={"items": [{"item_id": chai["id"], "qty": 2}]}).json()
    assert o1["total"] == 30.0 and o1["token_number"] >= 1
    o2 = api.as_("student01").post("/cafe/orders", json={"items": [{"item_id": chai["id"], "qty": 1}]}).json()
    assert o2["token_number"] == o1["token_number"] + 1
    third = api.as_("student01").post("/cafe/orders", json={"items": [{"item_id": chai["id"], "qty": 1}]})
    assert third.status_code == 409 and err(third) == "MAX_ACTIVE_ORDERS"
    cafe = api.as_("cafe")
    assert cafe.patch(f"/cafe/orders/{o1['id']}/status", json={"status": "READY"}).status_code == 400
    assert cafe.patch(f"/cafe/orders/{o1['id']}/status", json={"status": "CANCELLED"}).status_code == 403
    for st in ("PREPARING", "READY", "PICKED_UP"):
        assert cafe.patch(f"/cafe/orders/{o1['id']}/status", json={"status": st}).json()["status"] == st
    assert api.as_("student01").patch(f"/cafe/orders/{o2['id']}/status",
                                      json={"status": "CANCELLED"}).json()["status"] == "CANCELLED"
    # staff toggles availability
    off = cafe.patch(f"/cafe/menu-items/{chai['id']}", json={"available": False})
    assert off.json()["available"] is False
    assert api.as_("student01").patch(f"/cafe/menu-items/{chai['id']}", json={"available": True}).status_code == 403


# ---------------- library ----------------
def test_library_max_three_books_fine_and_reservation(api, db):
    lib = api.as_("library")
    books = api.as_("student01").get("/library/books", params={"page_size": 50}).json()["items"]
    assert api.as_("student01").get("/library/books", params={"q": "kalam"}).json()["total"] == 1
    sid = user_id(db, "student01")
    many = [b for b in books if b["available_copies"] >= 2][:4]
    issued = []
    for b in many[:3]:
        r = lib.post("/library/issues", json={"book_id": b["id"], "student_id": sid})
        assert r.status_code == 201, r.text
        issued.append(r.json())
    fourth = lib.post("/library/issues", json={"book_id": many[3]["id"], "student_id": sid})
    assert fourth.status_code == 409 and err(fourth) == "MAX_BOOKS_ISSUED"
    # renew once
    first = issued[0]
    assert api.as_("student01").post(f"/library/issues/{first['id']}/renew").status_code == 200
    again = api.as_("student01").post(f"/library/issues/{first['id']}/renew")
    assert err(again) == "RENEWAL_LIMIT"
    # 5 days late -> fine ₹10
    row = db.get(BookIssue, issued[1]["id"])
    row.due_at = now_utc() - timedelta(days=5)
    db.commit()
    assert library_fines(db) == 1
    ret = lib.post(f"/library/issues/{issued[1]['id']}/return")
    assert ret.status_code == 200 and ret.json()["fine"] == 10
    # reservation queue: single-copy book issued to student02, reserved by student03
    single = next(b for b in books if b["total_copies"] == 1)
    iss = lib.post("/library/issues", json={"book_id": single["id"], "student_id": user_id(db, "student02")}).json()
    res = api.as_("student03").post("/library/reservations", json={"book_id": single["id"]})
    assert res.status_code == 201 and res.json()["position"] == 1
    blocked = lib.post("/library/issues", json={"book_id": single["id"], "student_id": user_id(db, "student04")})
    assert blocked.status_code == 409
    lib.post(f"/library/issues/{iss['id']}/return")
    assert any(n["type"] == "LIBRARY_RESERVATION_READY"
               for n in api.as_("student03").get("/notifications").json()["items"])
    held = lib.post("/library/issues", json={"book_id": single["id"], "student_id": user_id(db, "student04")})
    assert err(held) == "BOOK_RESERVED"
    assert lib.post("/library/issues", json={"book_id": single["id"],
                                             "student_id": user_id(db, "student03")}).status_code == 201


def test_fine_calculation_unit():
    due = now_utc() - timedelta(days=3)
    assert fine_for(due) == 6
    assert fine_for(now_utc() + timedelta(days=1)) == 0


def test_reading_room_no_double_booking(api):
    d = str(today_ist() + timedelta(days=1))
    seats = api.as_("student01").get("/library/seats", params={"date": d}).json()
    assert len(seats) == 20 and seats[0]["slots"][0]["slot_start"] == "06:00" and len(seats[0]["slots"]) == 9
    body = {"seat_id": seats[0]["id"], "date": d, "slot_start": "08:00"}
    assert api.as_("student01").post("/library/seat-bookings", json=body).status_code == 201
    taken = api.as_("student02").post("/library/seat-bookings", json=body)
    assert taken.status_code == 409 and err(taken) == "SEAT_TAKEN"
    mine = api.as_("student01").post("/library/seat-bookings", json={**body, "seat_id": seats[1]["id"]})
    assert err(mine) == "SEAT_SLOT_CONFLICT"
    assert api.as_("student01").post("/library/seat-bookings", json={**body, "slot_start": "07:00"}).status_code == 400


# ---------------- medical ----------------
def test_health_privacy(api):
    d = str(today_ist() + timedelta(days=1))
    cslots = api.as_("student01").get("/medical/slots", params={"type": "COUNSELLOR", "date": d}).json()
    r = api.as_("student01").post("/medical/appointments", json={"type": "COUNSELLOR", "slot": cslots[0]["slot"],
                                                                 "reason": "Exam stress"})
    assert r.status_code == 201
    taken = api.as_("student02").post("/medical/appointments", json={"type": "COUNSELLOR", "slot": cslots[0]["slot"]})
    assert err(taken) == "SLOT_TAKEN"
    dslots = api.as_("student01").get("/medical/slots", params={"type": "DOCTOR", "date": d}).json()
    assert api.as_("student01").post("/medical/appointments", json={"type": "DOCTOR", "slot": dslots[0]["slot"],
                                                                    "reason": "Fever"}).status_code == 201
    kit = api.as_("student01").post("/medical/care-requests", json={"kind": "CARE_KIT", "note": "pads"})
    assert kit.status_code == 201 and kit.json()["label"] == "Care kit" and kit.json()["note"] is None
    counsel = api.as_("counsellor").get("/medical/requests").json()
    assert counsel["appointments"][0]["reason"] == "Exam stress" and counsel["care_requests"] == []
    med = api.as_("medical").get("/medical/requests").json()
    assert all(a["type"] == "DOCTOR" for a in med["appointments"]) and med["appointments"][0]["reason"] == "Fever"
    assert med["care_requests"][0]["label"] == "Care kit" and med["care_requests"][0]["room_label"]
    for who in ("warden.kirti", "chief", "gym"):
        assert api.as_(who).get("/medical/requests").status_code == 403
    assert api.as_("medical").patch(f"/medical/care-requests/{kit.json()['id']}",
                                    json={"status": "DELIVERED"}).json()["status"] == "DELIVERED"
