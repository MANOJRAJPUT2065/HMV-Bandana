# Frontend Notes

## OpenAPI alignment
- `backend/openapi.json` and `backend/CONTRACT_CHANGES.md` were not present yet when this frontend was generated.
- Once the backend exports `backend/openapi.json`, run `npm run gen:api` inside `frontend/` to regenerate `src/api/schema.d.ts` and verify field names against the generated OpenAPI types.

## Flexible response shapes currently supported
- `/hostels`, `/gym/slots`, `/cafe/menu`, `/fees/me`, `/emergency-contacts`, `/library/seats`, and `/attendance` accept either a bare array or a paginated `{items, total, page, page_size}` object.
- `/medical/requests` accepts either `{appointments, care_requests}` or `{items}`.
- `/outpasses/{id}/qr` uses `ttl_seconds` when returned, otherwise falls back to `60` seconds and refreshes at 75% of lifetime measured from the fetch moment.

## Mobile app note
- `frontend/` is built as an installable PWA (`vite-plugin-pwa`) for mobile + desktop web.
- A native Android/iOS wrapper (`apps/mobile` via bare React Native or Capacitor) can be added as the next step once the backend contract is finalized.
