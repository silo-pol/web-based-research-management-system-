# ResearchHub – AI-Powered Research Project Management System

## Overview

ResearchHub is a full-stack web application for managing academic research projects at a university. It supports five user roles: **Student**, **Advisor**, **Examiner**, **Dept Administrator**, and **System Administrator**.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite (port 5173) |
| Backend | Node.js + Express.js (port 4000) |
| Database | PostgreSQL 18 (`researchhub` DB) |
| ORM | Prisma |
| Real-time | Socket.IO |
| Auth | JWT (stored in `researchhub.token` in localStorage) |

---

## AI Features

| Feature | Where |
|---|---|
| **Title Originality Checker** | Submit Title page — checks new titles against internal DB + OpenAlex/Crossref |
| **AI Title Suggestions** | Submit Title page — suggests alternative research directions |
| **Research Chatbot** | Floating button (bottom-right) on student pages |
| **Plagiarism Detection** | "Plagiarism" tab on project detail page (advisor/examiner) |
| **Video Conferencing** | Chat header — Jitsi Meet iframe embed |
| **Real-time Messaging** | Socket.IO — messages pushed instantly without page refresh |

> AI responses gracefully degrade if Ollama is not running (returns a helpful fallback message).

---

## Setup

### Prerequisites
- Node.js ≥ 18
- PostgreSQL 18 running as a service (`postgresql-x64-18`)
- (Optional) [Ollama](https://ollama.ai) running locally on port 11434 for AI features

### 1. Database

```bash
# PostgreSQL trust auth is configured for 127.0.0.1 in pg_hba.conf (dev only)
psql -U postgres -c "CREATE DATABASE researchhub;"
```

### 2. Backend

```bash
cd backend
npm install
# Copy .env.example to .env and edit if needed
cp .env.example .env

npx prisma migrate deploy
npx prisma generate
node prisma/seed.js      # Seeds 14 demo users + projects

node src/server.js       # Starts on http://localhost:4000
```

### 3. Frontend

```bash
cd research-pms
npm install
npx vite --port 5173     # Starts on http://localhost:5173
```

---

## Demo Accounts

All accounts use password: **`Demo@1234`**

| Role | Email |
|---|---|
| Student | yohannes.gebre@student.smu.edu.et |
| Advisor | alemayehu.tesfaye@smu.edu.et |
| Examiner | samuel.wolde@smu.edu.et |
| Dept Admin | rahel.mekonnen@smu.edu.et |
| Sysadmin | kidus.abera@smu.edu.et |

---

## Environment Variables

`backend/.env` (copy from `.env.example`):

```env
DATABASE_URL="postgresql://postgres@127.0.0.1:5432/researchhub"
JWT_SECRET="change-this-in-production"
PORT=4000
CORS_ORIGIN=http://localhost:5173
OLLAMA_URL=http://localhost:11434
JITSI_DOMAIN=meet.jit.si
```

---

## Project Structure

```
research-pms/
├── backend/                    # Express API server
│   ├── prisma/
│   │   ├── schema.prisma       # Full DB schema
│   │   └── seed.js             # Demo data seeder
│   └── src/
│       ├── controllers/        # Route handlers
│       ├── routes/             # Express routers
│       ├── services/           # Business logic
│       ├── middleware/         # Auth, upload, etc.
│       ├── integrations/
│       │   ├── ai/             # Ollama client
│       │   ├── jitsi/          # Jitsi Meet client
│       │   └── academic-search/ # OpenAlex + Crossref
│       ├── sockets/            # Socket.IO handlers
│       └── utils/              # Helpers
│
└── research-pms/               # React frontend
    └── src/
        ├── components/
        │   ├── ai/             # NEW: TitleChecker, ResearchChatbot,
        │   │                   #      PlagiarismPanel, VideoConference
        │   ├── ui/             # Existing UI primitives
        │   ├── domain/         # Existing domain components
        │   └── layout/         # Existing layout components
        ├── context/
        │   ├── AuthContext.jsx  # JWT-based auth
        │   ├── DataContext.jsx  # Hybrid: backend + local state
        │   └── SocketContext.jsx # Socket.IO real-time
        ├── lib/
        │   ├── api.js          # Axios instance with JWT interceptors
        │   ├── apiService.js   # All backend API calls
        │   └── backendBootstrap.js # Initial data load from backend
        └── pages/
            ├── WorkflowPages.jsx  # Student dashboard + AI features
            ├── ProjectPages.jsx   # Project detail + Plagiarism tab
            └── shared/SharedPages.jsx # Messaging + Video
```

---

## Security Notes

> ⚠ **Development only**: PostgreSQL is configured with `trust` auth for localhost.
> Change `pg_hba.conf` back to `md5` or `scram-sha-256` for production.
>
> Never commit `.env` with real secrets.

---

## API Endpoints

| Group | Base Path |
|---|---|
| Auth | `POST /api/auth/login`, `GET /api/auth/me` |
| Users | `GET/POST/PATCH/DELETE /api/users` |
| Projects | `GET/POST/PATCH /api/projects` |
| Titles | `GET/POST/PATCH /api/titles` |
| Proposals | `GET/POST/PATCH /api/proposals` |
| Progress Reports | `GET/POST/PATCH /api/progress-reports` |
| Documents | `GET/POST/DELETE /api/documents` |
| Messages | `GET/POST /api/messages/:projectId/:channel` |
| Meetings | `GET/POST /api/meetings` |
| Evaluations | `GET/POST/PATCH /api/evaluations` |
| AI | `POST /api/ai/check-title`, `POST /api/ai/chat` |
| Plagiarism | `POST /api/plagiarism/analyze`, `GET /api/plagiarism/project/:projectId` |
| Video | `POST /api/video/rooms`, `GET /api/video/rooms/project/:projectId` |
| Reports | `GET /api/reports/overview` (admin only) |
| Audit | `GET /api/audit-logs` |
| Settings | `GET/PATCH /api/settings` |
