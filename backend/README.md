# HMV Hostel Hub — backend

FastAPI backend for the girls' hostel app of Hans Raj Mahila Maha Vidyalaya, Jalandhar (Kirti, Pragati, Ojasvi).
Student project · not an official HMV system. All demo people are made up.

- API docs: http://localhost:8000/docs · contract notes: [API_CONTRACT.md](API_CONTRACT.md) ·
  additions: [CONTRACT_CHANGES.md](CONTRACT_CHANGES.md) · schema: [openapi.json](openapi.json)
- Stack: Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, PostgreSQL 16 (SQLite for quick local runs),
  bcrypt, JWT, APScheduler, pytest.

## Run with Docker

```bash
docker compose up --build
```

Starts Postgres and the API on http://localhost:8000. It runs migrations and the seed on start.
If port 8000 is busy: `API_PORT=8010 docker compose up --build` (PowerShell: `$env:API_PORT=8010; docker compose up --build`).

## Run locally

```bash
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
copy .env.example .env            # macOS/Linux: cp .env.example .env   (SQLite by default)
alembic upgrade head
python seed.py
uvicorn app.main:app --reload
```

## Demo accounts (password `Demo@1234`)

| Role | Login |
|---|---|
| Chief warden | chief@hmv.test |
| Wardens | warden.kirti@hmv.test, warden.pragati@hmv.test, warden.ojasvi@hmv.test |
| Guards | guard.kirti@hmv.test, guard.pragati@hmv.test, guard.ojasvi@hmv.test |
| Staff | gym@, cafe@, library@, mess@, maintenance@, medical@, counsellor@ (all @hmv.test) |
| Students | student01@hmv.test … student30@hmv.test (01–10 Kirti, 11–20 Pragati, 21–30 Ojasvi); roll numbers HMV24001 … HMV24030 also work |

Students 10, 20 and 30 have no bed yet, so you can try allotment.

## Tests

```bash
pytest
```

Each test runs on a fresh copy of a seeded SQLite database. The scheduler is off in tests; jobs are called directly.

## Layout

```
app/main.py          app, CORS, routers, scheduler start
app/core/            config, security (bcrypt, JWT, QR tokens, rate limit), dependencies (role/scope), errors, ws hub
app/models/          SQLAlchemy models
app/schemas/         Pydantic request/response models
app/routers/         one router per module
app/services/        business rules, notifications (log-only email/SMS provider), audit, background jobs
alembic/             migrations
seed.py              demo data
export_openapi.py    writes openapi.json
tests/               pytest suite
```

## Background jobs

SOS escalation (20 s), late outpasses and safe-return reminders (60 s), overdue complaints (10 min), library fines (1 h).
Turn off with `SCHEDULER_ENABLED=false`.
