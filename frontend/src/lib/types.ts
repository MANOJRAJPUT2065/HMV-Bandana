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

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  facility?: Facility | null;
  hostel_id?: string | null;
  hostel_name?: HostelName | null;
  roll_no?: string | null;
  must_change_password?: boolean;
  phone?: string | null;
  room_number?: string | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: User;
}

export interface Guardian {
  name: string;
  relation: string;
  phone: string;
}

export interface Student {
  id: string;
  user_id?: string;
  full_name: string;
  email: string;
  roll_no: string;
  course: string;
  year: number;
  hostel_id: string;
  hostel_name?: HostelName;
  room_number?: string | null;
  bed_label?: string | null;
  phone?: string | null;
  blood_group?: string | null;
  home_address?: string | null;
  medical_notes?: string | null;
  guardians?: Guardian[];
}

export interface Hostel {
  id: string;
  name: HostelName;
  curfew_time: string;
  total_beds?: number;
  occupied_beds?: number;
}

export interface Bed {
  id: string;
  label: string;
  occupied: boolean;
  student_id?: string | null;
  student_name?: string | null;
  allocation_id?: string | null;
}

export interface Room {
  id: string;
  hostel_id: string;
  floor: number;
  room_number: string;
  capacity: number;
  beds: Bed[];
}

export interface RoomChangeRequest {
  id: string;
  student_id: string;
  student_name?: string;
  current_room?: string;
  preferred_floor?: number | null;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  note?: string | null;
  created_at: string;
}

export interface Outpass {
  id: string;
  student_id: string;
  student_name?: string;
  roll_no?: string;
  hostel_name?: HostelName;
  room_number?: string;
  type: OutpassType;
  destination: string;
  reason: string;
  start_time: string;
  end_time: string;
  status: OutpassStatus;
  guardian_confirmed: boolean;
  decision_note?: string | null;
  eta?: string | null;
  on_my_way_at?: string | null;
  created_at: string;
}

export interface OutpassQr {
  token: string;
  expires_at: string;
  ttl_seconds?: number;
}

export interface GateScanResult {
  result: "ALLOWED" | "DENIED";
  reason?: string | null;
  student?: {
    id: string;
    full_name: string;
    roll_no: string;
    hostel_name?: HostelName;
    room_number?: string | null;
  } | null;
}

export interface GateLog {
  id: string;
  outpass_id?: string | null;
  student_name: string;
  roll_no: string;
  direction: GateDirection;
  result: "ALLOWED" | "DENIED";
  reason?: string | null;
  scanned_at: string;
  guard_name?: string;
}

export interface AttendanceEntry {
  student_id: string;
  student_name?: string;
  roll_no?: string;
  room_number?: string;
  floor?: number;
  status: AttendanceStatus;
  auto_marked?: boolean;
}

export interface Visit {
  id: string;
  student_id: string;
  student_name?: string;
  hostel_name?: HostelName;
  guardian_name: string;
  relation: string;
  visit_date: string;
  expected_time?: string;
  purpose?: string | null;
  status: VisitStatus;
  visit_code?: string | null;
  refusal_reason?: string | null;
  checked_in_at?: string | null;
  checked_out_at?: string | null;
  created_at: string;
}

export interface SosAlert {
  id: string;
  student_id: string;
  student_name?: string;
  roll_no?: string;
  hostel_id: string;
  hostel_name?: HostelName;
  room_number?: string | null;
  note?: string | null;
  status: SosStatus;
  escalated?: boolean;
  acknowledged_by?: string | null;
  acknowledged_at?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  resolution_note?: string | null;
  created_at: string;
}

export interface ConfidentialReport {
  id: string;
  category: string;
  description: string;
  anonymous: boolean;
  reporter_name?: string | null;
  hostel_name?: HostelName | null;
  created_at: string;
}

export interface Complaint {
  id: string;
  student_id: string;
  student_name?: string;
  hostel_name?: HostelName;
  room_number?: string | null;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  description: string;
  photo_url?: string | null;
  assigned_to?: string | null;
  assigned_name?: string | null;
  resolution_note?: string | null;
  overdue?: boolean;
  resolved_at?: string | null;
  created_at: string;
}

export interface MessMenuDay {
  day: string;
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
}

export interface MessMenu {
  hostel_id: string;
  hostel_name?: HostelName;
  week_start: string;
  days: MessMenuDay[];
}

export interface DietRequest {
  id: string;
  student_id: string;
  student_name?: string;
  diet_type: string;
  details?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  created_at: string;
}

export interface GymSlot {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  trainer_name: string;
  capacity: number;
  booked_count: number;
  my_booking_id?: string | null;
  my_attendance?: "BOOKED" | "PRESENT" | "NO_SHOW" | "CANCELLED" | null;
  bookings?: {
    id: string;
    student_id: string;
    student_name: string;
    roll_no: string;
    status: string;
  }[];
}

export interface CafeMenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  is_veg: boolean;
  available: boolean;
  description?: string | null;
}

export interface CafeOrderItem {
  item_id: string;
  name?: string;
  qty: number;
  price?: number;
}

export interface CafeOrder {
  id: string;
  token_number: number | string;
  student_id: string;
  student_name?: string;
  items: CafeOrderItem[];
  total_amount: number;
  status: CafeOrderStatus;
  created_at: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  isbn: string;
  subject: string;
  total_copies: number;
  available_copies: number;
}

export interface LibraryIssue {
  id: string;
  book_id: string;
  book_title?: string;
  student_id: string;
  student_name?: string;
  roll_no?: string;
  issued_at: string;
  due_date: string;
  returned_at?: string | null;
  renewals_used: number;
  fine_amount: number;
}

export interface ReadingSeat {
  id: string;
  seat_number: string;
  slot_label: string;
  date: string;
  booked: boolean;
  booked_by_me?: boolean;
}

export interface MedicalAppointment {
  id: string;
  type: AppointmentType;
  student_id: string;
  student_name?: string;
  room_number?: string | null;
  slot: string;
  reason?: string | null;
  status: "BOOKED" | "COMPLETED" | "CANCELLED";
  created_at: string;
}

export interface CareRequest {
  id: string;
  student_id: string;
  student_name?: string;
  hostel_name?: HostelName;
  room_number?: string | null;
  label?: string;
  status: "PENDING" | "DELIVERED";
  created_at: string;
}

export interface Notice {
  id: string;
  title: string;
  body: string;
  hostel_id?: string | null;
  hostel_name?: HostelName | null;
  pinned: boolean;
  expires_at?: string | null;
  author_name?: string;
  created_at: string;
}

export interface FeeRecord {
  id: string;
  student_id: string;
  student_name?: string;
  roll_no?: string;
  semester: string;
  amount: number;
  due_date: string;
  status: "PAID" | "PENDING";
  paid_at?: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type?: string;
  read: boolean;
  created_at: string;
}

export interface EmergencyContact {
  id: string;
  label: string;
  name?: string | null;
  phone: string;
  hostel_name?: HostelName | null;
  priority?: number;
}

export interface HostelSetting {
  hostel_id?: string;
  hostel_name?: HostelName;
  curfew_time: string;
  visitor_start_time: string;
  visitor_end_time: string;
  gym_slot_capacity: number;
}

export interface DashboardSummary {
  occupancy_by_hostel: {
    hostel_name: HostelName;
    occupied: number;
    capacity: number;
  }[];
  students_out_now: number;
  late_returns_today: number;
  open_complaints_by_category: {
    category: ComplaintCategory;
    count: number;
  }[];
  sos_last_30_days: number;
  weekly_facility_use: {
    name: string;
    count: number;
  }[];
}

export interface WsAlertMessage {
  type: "SOS_NEW" | "SOS_UPDATED" | "OUTPASS_LATE";
  data: Record<string, unknown>;
}
