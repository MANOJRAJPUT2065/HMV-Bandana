import { http, HttpResponse } from "msw";

const BASE = "http://localhost:8000/api/v1";

export const handlers = [
  http.get(`${BASE}/healthz`, () => HttpResponse.json({ status: "ok" })),
  http.get(`${BASE}/hostels`, () =>
    HttpResponse.json([
      { id: 1, name: "Kirti", curfew_time: "20:00", floors: 3, total_beds: 75, occupied_beds: 54 },
      { id: 2, name: "Pragati", curfew_time: "20:00", floors: 3, total_beds: 75, occupied_beds: 48 },
      { id: 3, name: "Ojasvi", curfew_time: "20:00", floors: 3, total_beds: 75, occupied_beds: 42 },
    ]),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      visiting_hours: { start: "10:00", end: "18:00" },
      gym: { capacity: 15, trainer_name: "Ms. Kavya Sharma" },
      doctor_hours: { start: "10:00", end: "13:00", slot_minutes: 20 },
      counselling_hours: { start: "11:00", end: "16:00", slot_minutes: 60 },
      hostels: [
        { hostel_id: 1, name: "Kirti", curfew_time: "20:00" },
        { hostel_id: 2, name: "Pragati", curfew_time: "20:00" },
        { hostel_id: 3, name: "Ojasvi", curfew_time: "20:00" },
      ],
    }),
  ),
  http.get(`${BASE}/emergency-contacts`, () =>
    HttpResponse.json([
      { id: 1, name: "National Emergency", label: "Emergency", phone: "112", hostel_id: null, sort_order: 1 },
      { id: 2, name: "Women Helpline", label: "Helpline", phone: "181", hostel_id: null, sort_order: 2 },
      { id: 3, name: "Chief Warden", label: "Chief Warden", phone: "+91 98140 90001", hostel_id: null, sort_order: 3 },
    ]),
  ),
  http.get(`${BASE}/notices`, () =>
    HttpResponse.json({ items: [], total: 0, page: 1, page_size: 20 }),
  ),
  http.get(`${BASE}/notifications`, () =>
    HttpResponse.json({ items: [], total: 0, page: 1, page_size: 20 }),
  ),
  http.get(`${BASE}/sos`, () =>
    HttpResponse.json({ items: [], total: 0, page: 1, page_size: 20 }),
  ),
];
