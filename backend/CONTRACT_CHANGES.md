# Contract changes (additions to Part C)

Nothing in Part C was renamed or removed. These are additions in the same style. The frontend should treat
`openapi.json` as the source of truth.

## New enums
| Enum | Values | Used in |
|---|---|---|
| request_status | PENDING, APPROVED, REJECTED | room change requests, diet requests |
| request_decision | APPROVE, REJECT | room change + diet decisions (same as outpass decision) |
| gate_result | ALLOWED, DENIED | gate scan, gate logs |
| gate_kind | OUTPASS, VISIT | gate logs |
| report_category | HARASSMENT, RAGGING, SAFETY, OTHER | confidential reports |
| report_status | OPEN, IN_REVIEW, CLOSED | confidential reports |
| meal | BREAKFAST, LUNCH, SNACKS, DINNER | mess feedback, headcount |
| diet_type | JAIN, NO_ONION_GARLIC, MEDICAL | diet requests |
| gym_booking_status | BOOKED, CANCELLED, ATTENDED, NO_SHOW | gym bookings |
| reservation_status | WAITING, NOTIFIED, FULFILLED, CANCELLED | library reservations |
| appointment_status | BOOKED, COMPLETED, CANCELLED | medical appointments |
| care_request_kind | FIRST_AID, CARE_KIT | care requests |
| care_request_status | PENDING, IN_PROGRESS, DELIVERED | care requests |
| fee_status | PAID, PENDING | fees |

## New endpoints
- Auth/users: `GET/POST /users`, `PATCH /users/{id}`, `POST /users/{id}/reset-password` (chief warden).
- `GET /staff?facility=MAINTENANCE` → list of `UserBrief` (warden, chief warden) to assign complaints.
- `GET /students/lookup?roll_no=` → `UserBrief` (LIBRARY staff, warden of that hostel, chief) for the issue desk.
- Rooms: `GET /allocations` (history), `POST /allocations/{id}/transfer {bed_id}`, `GET /room-change-requests`.
  `PATCH /room-change-requests/{id}` body: `{decision, note, bed_id}` (`bed_id` needed to approve).
- Outpass: `GET /outpasses/{id}`. `GET /outpasses` also accepts `hostel_id`, `student_id`.
- Confidential reports: `PATCH /reports/{id} {status, note}` (chief warden).
- Complaints: `GET /complaints/{id}`, `GET /complaints/{id}/photo`. `PATCH` body: `{status, assigned_to, priority, note}`.
- Mess: `GET /mess/feedback`, `GET /mess/diet-requests`, `GET /mess/headcount?hostel_id=&date=`.
- Gym: `GET /gym/bookings?date=&slot_id=`. Attendance body is `{"status": "PRESENT"|"ABSENT"}` (attendance_status enum).
- Library: `POST /library/books`, `PATCH /library/books/{id}`, `GET /library/issues`, `GET /library/reservations`,
  `DELETE /library/reservations/{id}`, `GET /library/seat-bookings`, `DELETE /library/seat-bookings/{id}`.
  Seat booking body: `{seat_id, date, slot_start: "HH:MM"}`.
- Health: `GET /medical/slots?type=&date=`, `PATCH /medical/appointments/{id} {status, note}`,
  `PATCH /medical/care-requests/{id} {status}`. Care request body: `{kind, note}`.
- Fees: `PATCH /fees/{id}`.
- Notifications: `GET /notifications/unread-count`, `POST /notifications/read-all`.
- Settings: `POST /emergency-contacts`, `PATCH /emergency-contacts/{id}`, `DELETE /emergency-contacts/{id}`.

## Shapes worth knowing
- `POST /visits` body: `{guardian_id, scheduled_at, purpose}`. `PATCH /visits/{id}` body: `{status: APPROVED|REFUSED, note}`.
- `POST /visits/check-in` returns the visit on success; refusals are 400 errors with a code (and are logged).
- `GET /medical/requests` returns `{appointments, care_requests, total_appointments, total_care_requests, page, page_size}`.
- `POST /auth/login` response also has `token_type` and `expires_at`.
- `POST /students` and `POST /users` return `temporary_password` once when no password was given.
- WebSocket also sends `{"type": "CONNECTED"}` on connect and `PONG` in reply to `ping`.
- `GET /healthz` is also available as `GET /api/v1/healthz`.
