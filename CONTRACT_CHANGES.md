# Contract Alignment Notes (Frontend)

The frontend follows **Part C** of the HMV Hostel Hub spec strictly:
- Base URL: `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`)
- WebSocket: `VITE_WS_URL` (default `ws://localhost:8000/ws/alerts?token=...`)
- Error body: `{"error": {"code", "message", "fields"}}`
- List body: `{"items", "total", "page", "page_size"}`
- All enum strings and `snake_case` field names match Part C verbatim.
- No renames or breaking changes were introduced.

When `backend/openapi.json` is added to this repo, verify any optional response field shapes (such as `/medical/requests` returning `{appointments, care_requests}` or `{items}`, and `/hostels`, `/gym/slots`, `/cafe/menu`, `/fees/me` returning arrays or paginated objects — the frontend already handles both cleanly).
