import { http, HttpResponse } from "msw";

const BASE = "http://localhost:8000/api/v1";

export const handlers = [
  http.get(`${BASE}/healthz`, () => HttpResponse.json({ status: "ok" })),
  http.get(`${BASE}/hostels`, () =>
    HttpResponse.json([
      { id: "h-kirti", name: "Kirti", curfew_time: "20:00", total_beds: 72, occupied_beds: 54 },
      { id: "h-pragati", name: "Pragati", curfew_time: "20:00", total_beds: 72, occupied_beds: 48 },
      { id: "h-ojasvi", name: "Ojasvi", curfew_time: "20:00", total_beds: 72, occupied_beds: 42 },
    ]),
  ),
  http.get(`${BASE}/settings`, () =>
    HttpResponse.json({
      curfew_time: "20:00",
      visitor_start_time: "10:00",
      visitor_end_time: "18:00",
      gym_slot_capacity: 15,
    }),
  ),
  http.get(`${BASE}/emergency-contacts`, () =>
    HttpResponse.json([
      { id: "c-112", label: "National Emergency", phone: "112" },
      { id: "c-181", label: "Women Helpline", phone: "181" },
      { id: "c-cw", label: "Chief Warden", phone: "9876500001" },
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
