# HMV Hostel Hub — Frontend

Student project · not an official HMV system.

Mobile-first, installable React 18 + TypeScript + Vite PWA for **Hans Raj Mahila Maha Vidyalaya (HMV), Jalandhar** (Kirti, Pragati & Ojasvi girls' hostels).

## Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Runs at `http://localhost:5173`. Connects to the FastAPI backend at `VITE_API_BASE_URL` (default `http://localhost:8000/api/v1`) and WebSocket alerts at `VITE_WS_URL` (default `ws://localhost:8000/ws/alerts`).

## Build

```bash
npm run build
```

## Demo Accounts (password: `Demo@1234`)

- Student: `student01@hmv.test`
- Wardens: `warden.kirti@hmv.test`, `warden.pragati@hmv.test`, `warden.ojasvi@hmv.test`
- Chief Warden: `chief@hmv.test`
- Guards: `guard.kirti@hmv.test`, `guard.pragati@hmv.test`, `guard.ojasvi@hmv.test`
- Staff: `gym@hmv.test`, `cafe@hmv.test`, `library@hmv.test`, `mess@hmv.test`, `maintenance@hmv.test`, `medical@hmv.test`, `counsellor@hmv.test`
