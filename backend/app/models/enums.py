from enum import StrEnum


class Role(StrEnum):
    STUDENT = "STUDENT"
    WARDEN = "WARDEN"
    CHIEF_WARDEN = "CHIEF_WARDEN"
    GUARD = "GUARD"
    STAFF = "STAFF"


class Facility(StrEnum):
    GYM = "GYM"
    CAFE = "CAFE"
    LIBRARY = "LIBRARY"
    MESS = "MESS"
    MAINTENANCE = "MAINTENANCE"
    MEDICAL = "MEDICAL"
    COUNSELLING = "COUNSELLING"


class HostelName(StrEnum):
    Kirti = "Kirti"
    Pragati = "Pragati"
    Ojasvi = "Ojasvi"


class OutpassType(StrEnum):
    LOCAL = "LOCAL"
    HOME = "HOME"


class OutpassStatus(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    OUT = "OUT"
    RETURNED = "RETURNED"
    LATE = "LATE"
    CANCELLED = "CANCELLED"


class SOSStatus(StrEnum):
    OPEN = "OPEN"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"


class ComplaintCategory(StrEnum):
    ELECTRICAL = "ELECTRICAL"
    PLUMBING = "PLUMBING"
    CLEANING = "CLEANING"
    INTERNET = "INTERNET"
    FURNITURE = "FURNITURE"
    PEST = "PEST"
    WATER = "WATER"
    SAFETY = "SAFETY"


class ComplaintPriority(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class ComplaintStatus(StrEnum):
    OPEN = "OPEN"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"
    REOPENED = "REOPENED"
    CLOSED = "CLOSED"


class AttendanceStatus(StrEnum):
    PRESENT = "PRESENT"
    ABSENT = "ABSENT"
    ON_LEAVE = "ON_LEAVE"


class CafeOrderStatus(StrEnum):
    PLACED = "PLACED"
    PREPARING = "PREPARING"
    READY = "READY"
    PICKED_UP = "PICKED_UP"
    CANCELLED = "CANCELLED"


class VisitStatus(StrEnum):
    REQUESTED = "REQUESTED"
    APPROVED = "APPROVED"
    CHECKED_IN = "CHECKED_IN"
    CHECKED_OUT = "CHECKED_OUT"
    REFUSED = "REFUSED"


class GateDirection(StrEnum):
    OUT = "OUT"
    IN = "IN"


class AppointmentType(StrEnum):
    DOCTOR = "DOCTOR"
    COUNSELLOR = "COUNSELLOR"


# ---- additional enums (listed in CONTRACT_CHANGES.md) ----
class RequestDecision(StrEnum):
    APPROVE = "APPROVE"
    REJECT = "REJECT"


class RequestStatus(StrEnum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class GateResult(StrEnum):
    ALLOWED = "ALLOWED"
    DENIED = "DENIED"


class GateKind(StrEnum):
    OUTPASS = "OUTPASS"
    VISIT = "VISIT"


class ReportCategory(StrEnum):
    HARASSMENT = "HARASSMENT"
    RAGGING = "RAGGING"
    SAFETY = "SAFETY"
    OTHER = "OTHER"


class ReportStatus(StrEnum):
    OPEN = "OPEN"
    IN_REVIEW = "IN_REVIEW"
    CLOSED = "CLOSED"


class Meal(StrEnum):
    BREAKFAST = "BREAKFAST"
    LUNCH = "LUNCH"
    SNACKS = "SNACKS"
    DINNER = "DINNER"


class DietType(StrEnum):
    JAIN = "JAIN"
    NO_ONION_GARLIC = "NO_ONION_GARLIC"
    MEDICAL = "MEDICAL"


class GymBookingStatus(StrEnum):
    BOOKED = "BOOKED"
    CANCELLED = "CANCELLED"
    ATTENDED = "ATTENDED"
    NO_SHOW = "NO_SHOW"


class ReservationStatus(StrEnum):
    WAITING = "WAITING"
    NOTIFIED = "NOTIFIED"
    FULFILLED = "FULFILLED"
    CANCELLED = "CANCELLED"


class AppointmentStatus(StrEnum):
    BOOKED = "BOOKED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class CareRequestKind(StrEnum):
    FIRST_AID = "FIRST_AID"
    CARE_KIT = "CARE_KIT"


class CareRequestStatus(StrEnum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    DELIVERED = "DELIVERED"


class FeeStatus(StrEnum):
    PAID = "PAID"
    PENDING = "PENDING"
