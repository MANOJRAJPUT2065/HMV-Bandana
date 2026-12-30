import pytest
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.core.timeutil import now_utc
from app.models import Allocation, AuditLog
from tests.conftest import err, user_id


def _free_bed(api, hostel_id=1):
    rooms = api.as_("warden.kirti").get(f"/hostels/{hostel_id}/rooms", params={"available": True}).json()
    for room in rooms:
        for bed in room["beds"]:
            if not bed["occupied"]:
                return room, bed
    raise AssertionError("no free bed")


def test_rooms_seeded(api):
    rooms = api.as_("warden.kirti").get("/hostels/1/rooms").json()
    assert len(rooms) == 30 and {r["capacity"] for r in rooms} == {2, 3}
    assert len(api.as_("warden.kirti").get("/hostels/1/rooms", params={"floor": 2}).json()) == 10


def test_bed_double_allotment_blocked(api, db):
    # student10 (Kirti) has no bed in the seed; bed of student01 is occupied
    s10 = user_id(db, "student10")
    occupied_bed = db.scalar(select(Allocation.bed_id).where(Allocation.student_id == user_id(db, "student01")))
    r = api.as_("warden.kirti").post("/allocations", json={"student_id": s10, "bed_id": occupied_bed})
    assert r.status_code == 409 and err(r) in ("BED_OCCUPIED", "ROOM_FULL")
    # and the database itself refuses a second active allocation for the bed
    db.add(Allocation(student_id=s10, bed_id=occupied_bed, start_at=now_utc(), active=True))
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_allot_vacate_transfer_and_audit(api, db):
    s10 = user_id(db, "student10")
    _, bed = _free_bed(api)
    r = api.as_("warden.kirti").post("/allocations", json={"student_id": s10, "bed_id": bed["id"]})
    assert r.status_code == 201, r.text
    alloc = r.json()
    again = api.as_("warden.kirti").post("/allocations", json={"student_id": s10, "bed_id": bed["id"]})
    assert again.status_code == 409
    room2, bed2 = None, None
    for room in api.as_("warden.kirti").get("/hostels/1/rooms", params={"available": True}).json():
        for b in room["beds"]:
            if not b["occupied"] and b["id"] != bed["id"]:
                room2, bed2 = room, b
                break
        if bed2:
            break
    t = api.as_("warden.kirti").post(f"/allocations/{alloc['id']}/transfer", json={"bed_id": bed2["id"]})
    assert t.status_code == 200 and t.json()["bed_id"] == bed2["id"]
    v = api.as_("warden.kirti").delete(f"/allocations/{t.json()['id']}")
    assert v.status_code == 200 and v.json()["active"] is False
    history = api.as_("warden.kirti").get("/allocations", params={"student_id": s10}).json()
    assert history["total"] == 2
    actions = set(db.scalars(select(AuditLog.action)))
    assert {"ALLOCATION_CREATED", "ALLOCATION_TRANSFERRED", "ALLOCATION_VACATED"} <= actions


def test_room_full_rejected(api, db):
    # fill a 2-seater completely, then try a third student
    rooms = api.as_("warden.kirti").get("/hostels/1/rooms", params={"floor": 3}).json()
    room = next(r for r in rooms if r["capacity"] == 2 and r["occupied"] == 0)
    w = api.as_("warden.kirti")
    s10 = user_id(db, "student10")
    assert w.post("/allocations", json={"student_id": s10, "bed_id": room["beds"][0]["id"]}).status_code == 201
    new = w.post("/students", json={"email": "x1@hmv.test", "roll_no": "HMVX1", "full_name": "Extra One"}).json()
    assert w.post("/allocations", json={"student_id": new["id"], "bed_id": room["beds"][1]["id"]}).status_code == 201
    new2 = w.post("/students", json={"email": "x2@hmv.test", "roll_no": "HMVX2", "full_name": "Extra Two"}).json()
    r = w.post("/allocations", json={"student_id": new2["id"], "bed_id": room["beds"][1]["id"]})
    assert r.status_code == 409 and err(r) == "ROOM_FULL"


def test_warden_cross_hostel_access_blocked(api, db):
    w = api.as_("warden.kirti")
    r = w.get("/hostels/2/rooms")
    assert r.status_code == 403 and err(r) == "FORBIDDEN_HOSTEL"
    assert w.get("/students", params={"hostel_id": 2}).status_code == 403
    assert w.get(f"/students/{user_id(db, 'student11')}").status_code == 403  # Pragati student
    assert w.get("/outpasses").json()["items"] == [] or all(
        o["hostel_id"] == 1 for o in w.get("/outpasses").json()["items"])
    listing = w.get("/students").json()
    assert listing["total"] == 10 and all(s["hostel_id"] == 1 for s in listing["items"])


def test_student_privacy(api, db):
    me = api.as_("student01").get(f"/students/{user_id(db, 'student01')}").json()
    assert me["phone"] and me["room"] is not None
    assert api.as_("student01").get(f"/students/{user_id(db, 'student02')}").status_code == 403
    assert api.as_("student01").get("/students").status_code == 403
    assert api.as_("guard.kirti").get(f"/students/{user_id(db, 'student01')}").status_code == 403
    med = api.as_("medical").get(f"/students/{user_id(db, 'student09')}").json()
    assert med["medical_notes"] and med["phone"] is None and med["room"] is None


def test_student_edits_guardians_need_approval(api, db):
    sid = user_id(db, "student01")
    r = api.as_("student01").patch(f"/students/{sid}", json={
        "phone": "+91 99999 00000",
        "guardians": [{"name": "Mrs. Asha Sharma", "relation": "Aunt", "phone": "+91 98765 43210"}]})
    assert r.status_code == 200
    assert r.json()["guardians"][0]["approved"] is False
    assert api.as_("student01").patch(f"/students/{sid}", json={"year": 3}).status_code == 403


def test_room_change_request_flow(api, db):
    r = api.as_("student01").post("/room-change-requests", json={"reason": "Need a quieter room for exams"})
    assert r.status_code == 201
    _, bed = _free_bed(api)
    rej = api.as_("warden.pragati").patch(f"/room-change-requests/{r.json()['id']}",
                                          json={"decision": "APPROVE", "bed_id": bed["id"]})
    assert rej.status_code == 403
    ok = api.as_("warden.kirti").patch(f"/room-change-requests/{r.json()['id']}",
                                       json={"decision": "APPROVE", "bed_id": bed["id"], "note": "ok"})
    assert ok.status_code == 200 and ok.json()["status"] == "APPROVED"
    me = api.as_("student01").get(f"/students/{user_id(db, 'student01')}").json()
    assert me["room"]["bed_id"] == bed["id"]


def test_chief_user_management_and_role_audit(api, db):
    c = api.as_("chief")
    r = c.post("/users", json={"email": "guard2.kirti@hmv.test", "full_name": "New Guard", "role": "GUARD",
                               "hostel_id": 1})
    assert r.status_code == 201 and r.json()["temporary_password"]
    p = c.patch(f"/users/{r.json()['id']}", json={"role": "WARDEN"})
    assert p.status_code == 200 and p.json()["role"] == "WARDEN"
    assert "ROLE_CHANGED" in set(db.scalars(select(AuditLog.action)))
    assert api.as_("warden.kirti").get("/users").status_code == 403


def test_student_lookup_and_staff_list(api, db):
    r = api.as_("library").get("/students/lookup", params={"roll_no": "hmv24005"})
    assert r.status_code == 200 and r.json()["id"] == user_id(db, "student05") and "phone" not in r.json()
    assert api.as_("cafe").get("/students/lookup", params={"roll_no": "HMV24005"}).status_code == 403
    assert api.as_("warden.pragati").get("/students/lookup", params={"roll_no": "HMV24005"}).status_code == 403
    assert api.as_("library").get("/students/lookup", params={"roll_no": "NOPE1"}).status_code == 404
    staff = api.as_("warden.kirti").get("/staff", params={"facility": "MAINTENANCE"}).json()
    assert [s["full_name"] for s in staff] == ["Rekha Devi"]
    assert api.as_("student01").get("/staff", params={"facility": "MAINTENANCE"}).status_code == 403


def test_profile_null_clears_field(api, db):
    sid = user_id(db, "student01")
    r = api.as_("student01").patch(f"/students/{sid}", json={"phone": None, "medical_notes": None})
    assert r.status_code == 200 and r.json()["phone"] == ""
