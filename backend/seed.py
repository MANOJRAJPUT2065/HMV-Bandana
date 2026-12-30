"""Demo data. Every person here is made up. Run: python seed.py  (safe to re-run: skips if already seeded)."""
import sys
from datetime import date, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.core.timeutil import ist_at, now_utc, today_ist, week_start_ist
from app.models import (Allocation, Bed, Book, CafeItem, Complaint, EmergencyContact, Fee, Guardian, Hostel,
                        MessMenu, Notice, Outpass, ReadingSeat, Room, StudentProfile, User)
from app.models.enums import (ComplaintCategory, ComplaintPriority, ComplaintStatus, Facility, FeeStatus,
                              OutpassStatus, OutpassType, Role)
from app.services.settings_service import DEFAULTS, set_setting

DEMO_PASSWORD = "Demo@1234"
HOSTELS = ["Kirti", "Pragati", "Ojasvi"]

STUDENT_NAMES = [
    "Aanya Sharma", "Bhavya Kapoor", "Chahat Gill", "Diya Malhotra", "Esha Bansal", "Fatima Khan", "Gurleen Kaur",
    "Harleen Sandhu", "Ishita Verma", "Jasleen Dhillon", "Kavya Arora", "Lavanya Mehta", "Mehak Sethi",
    "Navya Chopra", "Ojal Batra", "Prachi Saini", "Riya Bhatia", "Simran Grewal", "Tanvi Sood", "Urvi Joshi",
    "Vanshika Rana", "Waheeda Ali", "Yashika Goyal", "Zoya Mirza", "Anika Thakur", "Baani Randhawa", "Charvi Ahuja",
    "Devika Nair", "Ekta Chauhan", "Gauri Mittal",
]
COURSES = ["B.Sc. Computer Science", "B.Com.", "B.A. English", "BCA", "B.Sc. Physics", "M.Com.", "B.Design",
           "B.A. Music"]
BLOOD = ["A+", "B+", "O+", "AB+", "A-", "O-", "B-"]

STAFF = [
    ("gym@hmv.test", "Kavya Sharma", Facility.GYM),
    ("cafe@hmv.test", "Neha Saini", Facility.CAFE),
    ("library@hmv.test", "Ritu Bedi", Facility.LIBRARY),
    ("mess@hmv.test", "Sunita Rani", Facility.MESS),
    ("maintenance@hmv.test", "Rekha Devi", Facility.MAINTENANCE),
    ("medical@hmv.test", "Dr. Anjali Sood", Facility.MEDICAL),
    ("counsellor@hmv.test", "Meera Khanna", Facility.COUNSELLING),
]

BOOKS = [
    ("Introduction to Algorithms", "Thomas H. Cormen", "9780262046305", "Computer Science", 2),
    ("Clean Code", "Robert C. Martin", "9780132350884", "Computer Science", 1),
    ("The Pragmatic Programmer", "Andrew Hunt", "9780135957059", "Computer Science", 1),
    ("Concepts of Physics Vol 1", "H. C. Verma", "9788177091878", "Physics", 3),
    ("Principles of Economics", "N. Gregory Mankiw", "9780357038314", "Economics", 2),
    ("Financial Accounting", "T. S. Grewal", "9789352720030", "Commerce", 3),
    ("Business Studies", "Poonam Gandhi", "9789386926569", "Commerce", 2),
    ("Pride and Prejudice", "Jane Austen", "9780141439518", "English Literature", 2),
    ("The God of Small Things", "Arundhati Roy", "9780679457312", "English Literature", 1),
    ("Wings of Fire", "A. P. J. Abdul Kalam", "9788173711466", "Biography", 2),
    ("Indian Polity", "M. Laxmikanth", "9789355325839", "Political Science", 2),
    ("Design of Everyday Things", "Don Norman", "9780465050659", "Design", 1),
    ("Hindustani Music: A Tradition in Transition", "Deepak Raja", "9788124603338", "Music", 1),
    ("Let Us C", "Yashavant Kanetkar", "9789355512765", "Computer Science", 3),
    ("Quantitative Aptitude", "R. S. Aggarwal", "9789352534029", "Mathematics", 2),
]

CAFE = [
    ("Masala Chai", "Beverages", 15, True), ("Cold Coffee", "Beverages", 50, True),
    ("Fresh Lime Soda", "Beverages", 35, True), ("Mango Lassi", "Beverages", 45, True),
    ("Veg Sandwich", "Snacks", 40, True), ("Paneer Tikka Sandwich", "Snacks", 60, True),
    ("Samosa (2 pcs)", "Snacks", 25, True), ("Aloo Tikki Burger", "Snacks", 55, True),
    ("Egg Roll", "Snacks", 50, False), ("Chicken Momos", "Snacks", 80, False),
    ("Veg Momos", "Snacks", 60, True), ("Masala Maggi", "Meals", 45, True),
    ("Chole Bhature", "Meals", 70, True), ("Veg Thali", "Meals", 90, True),
    ("Brownie", "Desserts", 50, True), ("Gulab Jamun (2 pcs)", "Desserts", 30, True),
]

MENU = [
    ("Aloo paratha, curd, tea", "Rajma chawal, roti, salad", "Samosa, tea", "Paneer butter masala, roti, rice, kheer"),
    ("Poha, banana, tea", "Kadhi pakora, rice, roti", "Bread pakora, tea", "Mix veg, dal tadka, roti, rice"),
    ("Idli sambar, chutney, coffee", "Chole, rice, roti, raita", "Biscuits, tea", "Aloo gobhi, dal makhani, roti"),
    ("Upma, sprouts, tea", "Dal, bhindi, roti, rice", "Veg sandwich, tea", "Kadai paneer, roti, jeera rice"),
    ("Methi paratha, curd, tea", "Sarson ka saag, makki roti", "Pav bhaji", "Malai kofta, roti, rice, gulab jamun"),
    ("Chole bhature, lassi", "Veg pulao, raita, papad", "Fruit chaat", "Matar paneer, dal, roti, rice"),
    ("Puri bhaji, tea", "Special thali, halwa", "Pakoras, tea", "Khichdi, kadhi, papad, achar"),
]


def phone(n: int) -> str:
    return f"+91 98140 {10000 + n:05d}"


def seed(db: Session, password_hash: str | None = None) -> bool:
    if db.scalar(select(User.id).where(User.email == "chief@hmv.test")):
        return False
    pw = password_hash or hash_password(DEMO_PASSWORD)  # hashed once; demo only

    def user(email, name, role, hostel=None, facility=None, roll=None):
        u = User(email=email, full_name=name, role=role, hostel_id=hostel.id if hostel else None, facility=facility,
                 roll_no=roll, password_hash=pw, must_change_password=False)
        db.add(u)
        return u

    for k, v in DEFAULTS.items():
        set_setting(db, k, v)

    hostels: dict[str, Hostel] = {}
    beds: dict[str, list[Bed]] = {}
    for name in HOSTELS:
        h = Hostel(name=name, curfew_time="20:00", floors=3)
        db.add(h)
        db.flush()
        hostels[name] = h
        beds[name] = []
        for floor in range(1, 4):
            for i in range(1, 11):
                cap = 2 if i % 2 else 3
                room = Room(hostel_id=h.id, floor=floor, number=f"{floor}{i:02d}", capacity=cap)
                db.add(room)
                db.flush()
                for label in "ABC"[:cap]:
                    b = Bed(room_id=room.id, label=label)
                    db.add(b)
                    beds[name].append(b)
    db.flush()

    chief = user("chief@hmv.test", "Dr. Kamini Bhalla", Role.CHIEF_WARDEN)
    wardens = {
        "Kirti": user("warden.kirti@hmv.test", "Mrs. Sarita Ahluwalia", Role.WARDEN, hostels["Kirti"]),
        "Pragati": user("warden.pragati@hmv.test", "Mrs. Pooja Sehgal", Role.WARDEN, hostels["Pragati"]),
        "Ojasvi": user("warden.ojasvi@hmv.test", "Mrs. Nirmal Kaur", Role.WARDEN, hostels["Ojasvi"]),
    }
    for name, guard_name in zip(HOSTELS, ["Baljit Kaur", "Santosh Kumari", "Paramjit Kaur"]):
        user(f"guard.{name.lower()}@hmv.test", guard_name, Role.GUARD, hostels[name])
    staff = {f: user(e, n, Role.STAFF, facility=f) for e, n, f in STAFF}
    db.flush()

    students: list[User] = []
    for i, name in enumerate(STUDENT_NAMES, start=1):
        hname = HOSTELS[(i - 1) // 10]
        s = user(f"student{i:02d}@hmv.test", name, Role.STUDENT, hostels[hname], roll=f"HMV24{i:03d}")
        s.profile = StudentProfile(course=COURSES[i % len(COURSES)], year=(i % 3) + 1, phone=phone(i),
                                   blood_group=BLOOD[i % len(BLOOD)],
                                   home_address=f"House {i * 7}, Model Town, {['Ludhiana', 'Amritsar', 'Patiala', 'Bathinda', 'Hoshiarpur'][i % 5]}, Punjab",
                                   medical_notes="Mild asthma, carries inhaler." if i % 9 == 0 else "")
        surname = name.split()[-1]
        s.profile.guardians = [
            Guardian(name=f"Mr. Rajesh {surname}", relation="Father", phone=phone(100 + i)),
            Guardian(name=f"Mrs. Seema {surname}", relation="Mother", phone=phone(200 + i)),
        ]
        students.append(s)
    db.flush()

    # allot: 9 of 10 students per hostel get a bed (one left unallotted for the demo)
    start = now_utc() - timedelta(days=120)
    for idx, s in enumerate(students):
        if idx % 10 == 9:
            continue
        hname = HOSTELS[idx // 10]
        bed = beds[hname][idx % 10]
        db.add(Allocation(student_id=s.id, bed_id=bed.id, start_at=start, allotted_by=wardens[hname].id))

    for i in range(1, 21):
        db.add(ReadingSeat(label=f"S{i:02d}"))
    for title, author, isbn, subject, copies in BOOKS:
        db.add(Book(title=title, author=author, isbn=isbn, subject=subject, total_copies=copies,
                    available_copies=copies))
    for name, cat, price, veg in CAFE:
        db.add(CafeItem(name=name, category=cat, price=price, is_veg=veg, available=name != "Chole Bhature"))

    ws = week_start_ist()
    for h in hostels.values():
        for d, (b, l, sn, dn) in enumerate(MENU):
            db.add(MessMenu(hostel_id=h.id, week_start=ws, day_of_week=d, breakfast=b, lunch=l, snacks=sn, dinner=dn))

    # emergency contacts
    order = 0
    for c in [("National Emergency", "Emergency", "112"), ("Women Helpline", "Helpline", "181"),
              (chief.full_name, "Chief Warden", "+91 98140 90001"),
              ("Medical Room", "Medical room (24x7)", "+91 98140 90002"),
              ("Counselling Cell", "Counselling", "+91 98140 90003")]:
        order += 1
        db.add(EmergencyContact(name=c[0], label=c[1], phone=c[2], sort_order=order))
    for n, hname in enumerate(HOSTELS):
        db.add(EmergencyContact(name=wardens[hname].full_name, label=f"Warden, {hname}",
                                phone=f"+91 98140 9010{n}", hostel_id=hostels[hname].id, sort_order=10))
        db.add(EmergencyContact(name=f"{hname} Guard Room", label="Guard room", phone=f"+91 98140 9020{n}",
                                hostel_id=hostels[hname].id, sort_order=11))

    # notices
    db.add(Notice(title="Welcome back to the hostel!", body="Please check the semester calendar on the notice board. "
                  "Hostel curfew is 8:00 PM.", hostel_id=None, pinned=True, created_by=chief.id))
    db.add(Notice(title="Water tank cleaning on Saturday", body="Water supply will be off from 10 AM to 1 PM.",
                  hostel_id=hostels["Kirti"].id, created_by=wardens["Kirti"].id,
                  expires_at=now_utc() + timedelta(days=10)))
    db.add(Notice(title="Yoga session in the lawn", body="Free yoga every Sunday 7 AM with the gym trainer.",
                  hostel_id=None, created_by=chief.id, expires_at=now_utc() + timedelta(days=30)))
    db.add(Notice(title="Room inspection", body="Room inspection on floor 2 this Friday evening.",
                  hostel_id=hostels["Pragati"].id, created_by=wardens["Pragati"].id))

    # outpasses
    today = today_ist()
    s1, s2, s3, s11 = students[0], students[1], students[2], students[10]
    db.add(Outpass(student_id=s1.id, hostel_id=s1.hostel_id, type=OutpassType.HOME,
                   start_at=ist_at(today + timedelta(days=3), time(9)), end_at=ist_at(today + timedelta(days=5), time(18)),
                   destination="Home, Ludhiana", reason="Cousin's wedding"))
    db.add(Outpass(student_id=s2.id, hostel_id=s2.hostel_id, type=OutpassType.LOCAL,
                   start_at=ist_at(today + timedelta(days=1), time(15)),
                   end_at=ist_at(today + timedelta(days=1), time(18)), destination="Model Town market",
                   reason="Stationery shopping", status=OutpassStatus.APPROVED,
                   decided_by=wardens["Kirti"].id, decided_at=now_utc()))
    db.add(Outpass(student_id=s3.id, hostel_id=s3.hostel_id, type=OutpassType.LOCAL,
                   start_at=ist_at(today - timedelta(days=2), time(14)),
                   end_at=ist_at(today - timedelta(days=2), time(17)), destination="Dentist, Civil Lines",
                   status=OutpassStatus.RETURNED, decided_by=wardens["Kirti"].id,
                   out_at=ist_at(today - timedelta(days=2), time(14, 5)),
                   in_at=ist_at(today - timedelta(days=2), time(16, 40))))
    db.add(Outpass(student_id=s11.id, hostel_id=s11.hostel_id, type=OutpassType.HOME,
                   start_at=ist_at(today + timedelta(days=7), time(8)),
                   end_at=ist_at(today + timedelta(days=9), time(19)), destination="Home, Amritsar",
                   reason="Family visit"))

    # complaints
    for s, cat, desc, status, age in [
        (students[3], ComplaintCategory.ELECTRICAL, "Tube light in room flickers at night.", ComplaintStatus.OPEN, 1),
        (students[4], ComplaintCategory.WATER, "No hot water in floor 1 bathroom.", ComplaintStatus.IN_PROGRESS, 3),
        (students[12], ComplaintCategory.INTERNET, "Wi-Fi very slow after 9 PM.", ComplaintStatus.OPEN, 4),
        (students[21], ComplaintCategory.PLUMBING, "Leaking tap in the washroom.", ComplaintStatus.RESOLVED, 2),
    ]:
        pr = ComplaintPriority.HIGH if cat in (ComplaintCategory.WATER, ComplaintCategory.SAFETY) \
            else ComplaintPriority.MEDIUM
        c = Complaint(student_id=s.id, hostel_id=s.hostel_id, category=cat, priority=pr, description=desc,
                      status=status, created_at=now_utc() - timedelta(days=age))
        if status != ComplaintStatus.OPEN:
            c.assigned_to = staff[Facility.MAINTENANCE].id
        if status == ComplaintStatus.RESOLVED:
            c.resolved_at = now_utc() - timedelta(hours=6)
        db.add(c)

    # fees
    for i, s in enumerate(students):
        db.add(Fee(student_id=s.id, hostel_id=s.hostel_id, semester="2026 Odd Semester", amount=42000,
                   due_date=date(2026, 7, 31), status=FeeStatus.PAID, created_by=wardens[HOSTELS[i // 10]].id))
        db.add(Fee(student_id=s.id, hostel_id=s.hostel_id, semester="2027 Even Semester", amount=42000,
                   due_date=date(2027, 1, 31), status=FeeStatus.PAID if i % 4 == 0 else FeeStatus.PENDING,
                   created_by=wardens[HOSTELS[i // 10]].id))
    db.commit()
    return True


if __name__ == "__main__":
    with SessionLocal() as session:
        created = seed(session)
    print("Seeded demo data. Password for every account: Demo@1234" if created else "Already seeded; nothing to do.")
    sys.exit(0)
