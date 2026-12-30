// Exact API contract enums and types (Part C — snake_case)

export type Role = "STUDENT" | "WARDEN" | "CHIEF_WARDEN" | "GUARD" | "STAFF";
export type Facility =
  | "GYM"
  | "CAFE"
  | "LIBRARY"
  | "MESS"
  | "MAINTENANCE"
  | "MEDICAL"
  | "COUNSELLING";
export type HostelName = "Kirti" | "Pragati" | "Ojasvi";
export type OutpassType = "LOCAL" | "HOME";
export type OutpassStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "OUT"
  | "RETURNED"
  | "LATE"
  | "CANCELLED";
export type SosStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export type ComplaintCategory =
  | "ELECTRICAL"
  | "PLUMBING"
  | "CLEANING"
  | "INTERNET"
  | "FURNITURE"
  | "PEST"
  | "WATER"
  | "SAFETY";
export type ComplaintPriority = "LOW" | "MEDIUM" | "HIGH";
export type ComplaintStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "REOPENED"
  | "CLOSED";
export type AttendanceStatus = "PRESENT" | "ABSENT" | "ON_LEAVE";
export type CafeOrderStatus =
  | "PLACED"
  | "PREPARING"
  | "READY"
  | "PICKED_UP"
  | "CANCELLED";
export type VisitStatus =
  | "REQUESTED"
  | "APPROVED"
  | "CHECKED_IN"
  | "CHECKED_OUT"
  | "REFUSED";
export type GateDirection = "OUT" | "IN";
export type AppointmentType = "DOCTOR" | "COUNSELLOR";

export type Id = number;
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type GateResult = "ALLOWED" | "DENIED";
export type Meal = "BREAKFAST" | "LUNCH" | "SNACKS" | "DINNER";
export type DietType = "JAIN" | "NO_ONION_GARLIC" | "MEDICAL";
export type ReportCategory = "HARASSMENT" | "RAGGING" | "SAFETY" | "OTHER";
export type ReportStatus = "OPEN" | "IN_REVIEW" | "CLOSED";
export type GymBookingStatus = "BOOKED" | "CANCELLED" | "ATTENDED" | "NO_SHOW";
export type ReservationStatus = "WAITING" | "NOTIFIED" | "FULFILLED" | "CANCELLED";
export type AppointmentStatus = "BOOKED" | "COMPLETED" | "CANCELLED";
export type CareRequestKind = "FIRST_AID" | "CARE_KIT";
export type CareRequestStatus = "PENDING" | "IN_PROGRESS" | "DELIVERED";
export type FeeStatus = "PAID" | "PENDING";

// Shapes below mirror backend/openapi.json (the source of truth). Times are ISO 8601 with +05:30.

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

export interface ListResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

/** Public view of a student used inside other records. */
export interface UserBrief {
  id: Id;
  full_name: string;
  roll_no: string | null;
  hostel_id: Id | null;
  hostel_name: HostelName | null;
}

export interface User {
  id: Id;
  email: string;
  roll_no: string | null;
  full_name: string;
  role: Role;
  hostel_id: Id | null;
  hostel_name: HostelName | null;
  facility: Facility | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
}

export interface AdminUser extends User {
  temporary_password?: string | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_at: string;
  user: User;
}

export interface Guardian {
  id: Id;
  name: string;
  relation: string;
  phone: string;
  approved: boolean;
}

export interface GuardianInput {
  name: string;
  relation: string;
  phone: string;
}

export interface RoomInfo {
  allocation_id: Id;
  bed_id: Id;
  bed_label: string;
  room_id: Id;
  room_number: string;
  floor: number;
}

export interface Student {
  id: Id;
  email: string;
  roll_no: string | null;
  full_name: string;
  hostel_id: Id | null;
  hostel_name: HostelName | null;
  is_active: boolean;
  course: string | null;
  year: number | null;
  blood_group: string | null;
  /** private fields: null when the viewer may not see them */
  phone: string | null;
  home_address: string | null;
  medical_notes: string | null;
  room: RoomInfo | null;
  guardians: Guardian[];
  temporary_password?: string | null;
}

export interface Hostel {
  id: Id;
  name: HostelName;
  curfew_time: string;
  floors: number;
  total_beds: number;
  occupied_beds: number;
}

export interface Bed {
  id: Id;
  label: string;
  occupied: boolean;
  allocation_id: Id | null;
  student: UserBrief | null;
}

export interface Room {
  id: Id;
  hostel_id: Id;
  floor: number;
  number: string;
  capacity: number;
  occupied: number;
  available: number;
  beds: Bed[];
}

export interface Allocation {
  id: Id;
  student: UserBrief;
  bed_id: Id;
  bed_label: string;
  room_id: Id;
  room_number: string;
  floor: number;
  hostel_id: Id;
  active: boolean;
  start_at: string;
  end_at: string | null;
  end_reason: string | null;
}

export interface RoomChangeRequest {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  reason: string;
  preferred_room: string | null;
  status: RequestStatus;
  decided_at: string | null;
  decision_note: string | null;
  new_bed_id: Id | null;
  created_at: string;
}

export interface Outpass {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  type: OutpassType;
  status: OutpassStatus;
  start_at: string;
  end_at: string;
  destination: string;
  reason: string;
  guardian_confirmed: boolean;
  guardian_confirmed_at: string | null;
  decided_by: Id | null;
  decided_at: string | null;
  decision_note: string | null;
  out_at: string | null;
  in_at: string | null;
  eta: string | null;
  on_my_way_at: string | null;
  late_at: string | null;
  created_at: string;
}

export interface OutpassQr {
  token: string;
  expires_at: string;
}

export interface GateScanResult {
  result: GateResult;
  reason: string;
  student: UserBrief | null;
  outpass_id: Id | null;
}

export interface GateLog {
  id: Id;
  hostel_id: Id;
  guard_id: Id;
  kind: "OUTPASS" | "VISIT";
  direction: GateDirection;
  result: GateResult;
  reason: string;
  outpass_id: Id | null;
  visit_id: Id | null;
  student: UserBrief | null;
  created_at: string;
}

/** Row of GET /attendance */
export interface AttendanceRow {
  student: UserBrief;
  floor: number | null;
  room_number: string | null;
  status: AttendanceStatus | null;
  marked: boolean;
  has_active_outpass: boolean;
}

export interface AttendanceSaveResult {
  date: string;
  saved: number;
  on_leave: number;
  absent_alerts: number;
  rows: AttendanceRow[];
}

export interface Visit {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  guardian: { id: Id; name: string; relation: string };
  scheduled_at: string;
  purpose: string;
  location: string;
  status: VisitStatus;
  /** only the student sees the code */
  visit_code: string | null;
  decided_at: string | null;
  note: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  created_at: string;
}

export interface SosAlert {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  room_label: string | null;
  note: string;
  status: SosStatus;
  acknowledged_by: Id | null;
  acknowledged_at: string | null;
  acknowledge_note: string | null;
  resolved_by: Id | null;
  resolved_at: string | null;
  resolve_note: string | null;
  escalated: boolean;
  escalated_at: string | null;
  created_at: string;
}

export interface ConfidentialReport {
  id: Id;
  category: ReportCategory;
  description: string;
  anonymous: boolean;
  student: UserBrief | null;
  hostel_id: Id | null;
  status: ReportStatus;
  chief_note: string | null;
  created_at: string;
}

export interface Complaint {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  description: string;
  has_photo: boolean;
  /** API path, e.g. /api/v1/complaints/5/photo — needs the Bearer token */
  photo_url: string | null;
  status: ComplaintStatus;
  assigned_to: Id | null;
  assignee: UserBrief | null;
  note: string | null;
  is_overdue: boolean;
  resolved_at: string | null;
  updated_at: string | null;
  created_at: string;
}

export interface MessMenuDay {
  /** 0 = Monday */
  day_of_week: number;
  date: string | null;
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

export interface MessMenu {
  hostel_id: Id;
  week_start: string;
  is_template: boolean;
  days: MessMenuDay[];
}

export interface MessFeedback {
  id: Id;
  student_id: Id;
  hostel_id: Id;
  date: string;
  meal: Meal;
  rating: number;
  comment: string;
  created_at: string;
}

export interface DietRequest {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  diet_type: DietType;
  details: string;
  status: RequestStatus;
  decision_note: string | null;
  created_at: string;
}

export interface MealCount {
  meal: Meal;
  residents: number;
  off: number;
  expected: number;
  off_students: UserBrief[];
}

export interface MessHeadcount {
  hostel_id: Id;
  date: string;
  meals: MealCount[];
}

export interface GymSlot {
  id: Id;
  date: string;
  start_at: string;
  end_at: string;
  capacity: number;
  booked: number;
  available: number;
  trainer_name: string;
  my_booking_id: Id | null;
}

export interface GymBooking {
  id: Id;
  slot_id: Id;
  student: UserBrief;
  date: string;
  status: GymBookingStatus;
  start_at: string;
  end_at: string;
  created_at: string;
}

export interface CafeMenuItem {
  id: Id;
  name: string;
  category: string;
  price: number;
  is_veg: boolean;
  available: boolean;
  description: string;
}

export interface CafeOrderItem {
  item_id: Id;
  name: string;
  qty: number;
  unit_price: number;
}

export interface CafeOrder {
  id: Id;
  student: UserBrief;
  token_number: number;
  order_date: string;
  status: CafeOrderStatus;
  total: number;
  items: CafeOrderItem[];
  created_at: string;
  updated_at: string | null;
}

export interface LibraryBook {
  id: Id;
  title: string;
  author: string;
  isbn: string;
  subject: string;
  total_copies: number;
  available_copies: number;
  waiting: number;
}

export interface LibraryIssue {
  id: Id;
  book: LibraryBook;
  student: UserBrief;
  issued_at: string;
  due_at: string;
  returned_at: string | null;
  renewals: number;
  /** ₹, live for open issues, fixed on return */
  fine: number;
  overdue: boolean;
  days_late: number;
}

export interface LibraryReservation {
  id: Id;
  book: LibraryBook;
  student: UserBrief;
  status: ReservationStatus;
  position: number | null;
  notified_at: string | null;
  created_at: string;
}

export interface SeatSlot {
  start_at: string;
  end_at: string;
  /** "06:00" … "22:00" — send this when booking */
  slot_start: string;
  booked: boolean;
  mine: boolean;
}

export interface ReadingSeat {
  id: Id;
  label: string;
  slots: SeatSlot[];
}

export interface SeatBooking {
  id: Id;
  seat_id: Id;
  seat_label: string;
  student_id: Id;
  date: string;
  start_at: string;
  end_at: string;
  cancelled: boolean;
}

export interface MedicalAppointment {
  id: Id;
  kind: "APPOINTMENT";
  student: UserBrief;
  type: AppointmentType;
  slot: string;
  /** null unless the viewer may read it */
  reason: string | null;
  status: AppointmentStatus;
  staff_note: string | null;
  created_at: string;
}

export interface CareRequest {
  id: Id;
  kind: CareRequestKind;
  /** "Care kit" or "First aid" */
  label: string;
  student: UserBrief;
  room_label: string | null;
  note: string | null;
  status: CareRequestStatus;
  created_at: string;
  updated_at: string | null;
}

export interface MedicalRequests {
  appointments: MedicalAppointment[];
  care_requests: CareRequest[];
  total_appointments: number;
  total_care_requests: number;
  page: number;
  page_size: number;
}

export interface MedicalSlot {
  slot: string;
  available: boolean;
}

export interface Notice {
  id: Id;
  title: string;
  body: string;
  /** null = all hostels */
  hostel_id: Id | null;
  pinned: boolean;
  expires_at: string | null;
  created_by: Id;
  author_name: string;
  created_at: string;
}

export interface FeeRecord {
  id: Id;
  student: UserBrief;
  hostel_id: Id;
  semester: string;
  amount: number;
  due_date: string;
  status: FeeStatus;
  overdue: boolean;
  created_at: string;
}

export interface NotificationItem {
  id: Id;
  type: string;
  title: string;
  body: string;
  entity: string | null;
  entity_id: Id | null;
  read_at: string | null;
  created_at: string;
}

export interface EmergencyContact {
  id: Id;
  name: string;
  label: string;
  phone: string;
  hostel_id: Id | null;
  sort_order: number;
}

export interface HoursRange {
  start: string;
  end: string;
}

export interface SlotHours extends HoursRange {
  slot_minutes: number;
}

export interface Settings {
  visiting_hours: HoursRange;
  gym: { capacity: number; trainer_name: string };
  doctor_hours: SlotHours;
  counselling_hours: SlotHours;
  hostels: { hostel_id: Id; name: HostelName; curfew_time: string }[];
}

export interface HostelOccupancy {
  hostel_id: Id;
  hostel_name: HostelName;
  total_beds: number;
  occupied_beds: number;
  occupancy_rate: number;
  students: number;
  out_now: number;
  late_today: number;
  open_complaints: number;
  open_sos: number;
}

export interface DashboardSummary {
  generated_at: string;
  hostels: HostelOccupancy[];
  students_out_now: number;
  late_returns_today: number;
  pending_outpasses: number;
  open_complaints_by_category: Record<ComplaintCategory, number>;
  overdue_complaints: number;
  sos_last_30_days: number;
  sos_open: number;
  sos_by_day: { date: string; count: number }[];
  usage_this_week: {
    gym_bookings: number;
    gym_attended: number;
    cafe_orders: number;
    library_issues: number;
    seat_bookings: number;
  };
}

export interface WsAlertMessage {
  type: "CONNECTED" | "PONG" | "SOS_NEW" | "SOS_UPDATED" | "OUTPASS_LATE";
  data: Record<string, unknown>;
}
