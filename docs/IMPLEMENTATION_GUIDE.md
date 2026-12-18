# CampusOS — Complete Implementation & Packages Guide
*Team: **Srabon** (`ai-service/` + Infra + Merging), **Rashni** (`backend/`), **Rafiu** (`frontend/`)*

---

## 1. Software & Packages to Install

### A. System Software (Install on Laptops)
| Tool | Who Needs It | Download / Notes |
|---|---|---|
| **Git** | All 3 (Srabon, Rashni, Rafiu) | `git-scm.com/download/win` (already installed on Srabon's PC) |
| **VS Code** | All 3 | `code.visualstudio.com` (recommended extensions: Python, ESLint, Tailwind CSS IntelliSense) |
| **Python 3.12** | Srabon & Rashni (all 3 if running full stack) | `python.org/downloads` — **TICK "Add Python to PATH"** during install! |
| **Node.js 22 LTS** | Rafiu (and Srabon to test full stack) | `nodejs.org` (includes `npm`) |
| **Docker Desktop** *(optional in Sprint 1)* | Srabon (optional for others) | `docker.com` — runs PostgreSQL + `pgvector` + Redis. *(Sprint 1 works with SQLite automatically even without Docker!)* |
| **Gemini API Key** *(free tier)* | Srabon | `aistudio.google.com` → Create API key → put in `ai-service/.env` |

### B. Python Packages — Rashni (`backend/requirements.txt`)
| Sprint | Packages | Purpose |
|---|---|---|
| **Sprint 1 (Installed now)** | `Django==5.1.4`, `djangorestframework==3.15.2`, `djangorestframework-simplejwt==5.3.1`, `django-cors-headers==4.6.0`, `python-dotenv==1.0.1`, `psycopg2-binary==2.9.10` | Core OOP framework, REST APIs, JWT auth, CORS, Postgres driver |
| **Sprint 2–4 (Added later)** | `celery`, `redis`, `Pillow`, `django-filter`, `openpyxl` | Async jobs, image/PDF handling, CSV/Excel marks upload, query filters |
| **Sprint 5–6 (Added later)** | `reportlab` or `weasyprint`, `qrcode[pil]` | Official Student Marksheet PDF generation & Dynamic QR Attendance |

### C. Python Packages — Srabon (`ai-service/requirements.txt`)
| Sprint | Packages | Purpose |
|---|---|---|
| **Sprint 1 (Installed now)** | `fastapi==0.115.6`, `uvicorn[standard]==0.34.0`, `pydantic==2.10.4`, `pydantic-settings==2.7.1`, `httpx==0.28.1`, `python-dotenv==1.0.1`, `google-genai==1.2.0`, `langgraph==0.2.62`, `langchain-core==0.3.29`, `pypdf==5.1.0` | FastAPI server, JWT forwarding to Django, Gemini SDK, LangGraph agents, PDF reader |
| **Sprint 2–4 (Added later)** | `pgvector`, `psycopg[binary]`, `pymupdf` (`fitz`), `python-pptx`, `scikit-learn` | Vector storage, fast PDF/PPT extraction, exact-copy & text similarity check |
| **Sprint 5–6 (Added later)** | `pytesseract` (or Gemini Vision OCR), `pdfplumber` | Scanned Result PDF table extraction & Alumni certificate OCR |

### D. Node / npm Packages — Rafiu (`frontend/package.json`)
| Sprint | Packages | Purpose |
|---|---|---|
| **Sprint 1 (Installed now)** | `next@15.1.3`, `react@19`, `react-dom@19`, `lucide-react`, `tailwindcss`, `typescript` | Web App framework, icons, styling, strict types |
| **Sprint 2–6 (Added later)** | `@tanstack/react-query`, `recharts`, `html5-qrcode` | API caching, GPA trend & PYQ heatmap charts, QR attendance scanner |

---

## 2. Complete Project Structure (`E:\CampusOS`)

```text
E:\CampusOS
├── .gitignore                 # Ignores _team_handoff/, .env, .venv/, node_modules/, db.sqlite3
├── README.md                  # Repo overview
├── docker-compose.yml         # PostgreSQL 16 (pgvector) + Redis 7
├── backend/                   # [Rashni] Django 5 + DRF + SimpleJWT (Port 8000)
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── config/                # settings.py, urls.py, wsgi.py
│   └── apps/
│       ├── accounts/          # User (9 roles), Profiles, AuditLog, JWT Auth API
│       ├── departments/       # Department, Program, Batch, Course, CourseOffering
│       ├── modules/           # ModuleRegistry (P1 Active + Coming Soon) + seed_cse
│       ├── notices/           # [Sprint 2] Targeted Notice Board
│       ├── consultations/     # [Sprint 2] Teacher Consultation Hours
│       ├── classroom/         # [Sprint 3] Smart Classroom & Submissions
│       ├── marks/             # [Sprint 3] Draft -> Publish Marks + Registrar Queue
│       ├── knowledge/         # [Sprint 4] PYQs, Notes, Slides, Verification, Points
│       ├── library/           # [Sprint 4] Dept. Seminar Library + Book Requests
│       ├── results/           # [Sprint 5] Result Integration, Exam Controller, Marksheet
│       └── alumni/            # [Sprint 6] Alumni Registration, Directory & Attendance/Routine
├── ai-service/                # [Srabon] FastAPI + LangGraph + Gemini (Port 8001)
│   ├── requirements.txt
│   ├── .env.example
│   └── app/
│       ├── main.py            # /ai/health, /ai/chat (and future agent endpoints)
│       ├── config.py          # .env settings
│       ├── tools/django_client.py   # Calls Django with USER'S JWT (permission-aware!)
│       └── agents/copilot.py  # CampusCopilotFacade -> specialist agents
├── frontend/                  # [Rafiu] Next.js 15 + TypeScript + Tailwind (Port 3000)
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── lib/api.ts         # Central typed API client (Django :8000 + AI :8001)
│       └── app/               # /, /login, /register, /dashboard (+ Sprint 2-6 pages)
├── docs/                      # Proposal, Feature List, Plan, UI Specs, GitHub Guide
└── _team_handoff/             # [GIT-IGNORED] Staging folders to share packages with Rashni & Rafiu
```

---

## 3. How All 3 Services Connect (API & Security Blueprint)

```mermaid
flowchart LR
    F["Frontend (Rafiu)\nNext.js :3000"] -- "1. Login -> gets JWT\n2. REST calls + Bearer JWT" --> B["Backend (Rashni)\nDjango DRF :8000"]
    F -- "3. Chat / AI calls + Bearer JWT" --> A["AI Service (Srabon)\nFastAPI :8001"]
    A -- "4. Verifies JWT & calls APIs\nas the logged-in user" --> B
    B --> DB[("SQLite (Sprint 1)\nPostgres+pgvector (Sprint 2+)")]
    A --> LLM["Gemini API"]
```

### Key Connection Rules
1. **Ports:**
   - Frontend: `http://localhost:3000`
   - Backend (Django): `http://localhost:8000` (API prefix: `/api/`, Admin: `/admin/`)
   - AI Service (FastAPI): `http://localhost:8001` (API prefix: `/ai/`, Swagger Docs: `/docs`)
2. **CORS:** Both Django (`CORS_ALLOWED_ORIGINS`) and FastAPI (`CORS_ORIGINS`) explicitly allow `http://localhost:3000`.
3. **Single Source of Truth for Auth:** Django issues JWT tokens at `POST /api/auth/login/`. Frontend stores the access token and sends `Authorization: Bearer <token>` to **both** Django and FastAPI.
4. **Permission-Aware AI:** FastAPI never trusts a role sent by the browser—it forwards the Bearer token to Django `GET /api/auth/me/` to verify the real user and role before running any agent!

---

## 4. How to Run All 3 Services Together (Once Merged to `dev`)

Open **3 separate PowerShell terminals** inside `E:\CampusOS`:

**Terminal 1 — Backend (Django on `:8000`)**
```powershell
cd E:\CampusOS\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py makemigrations accounts departments modules
python manage.py migrate
python manage.py seed_cse
python manage.py runserver 8000
```

**Terminal 2 — AI Service (FastAPI on `:8001`)**
```powershell
cd E:\CampusOS\ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
# (Optional) Paste your Gemini API key into .env
uvicorn app.main:app --reload --port 8001
```

**Terminal 3 — Frontend (Next.js on `:3000`)**
```powershell
cd E:\CampusOS\frontend
copy .env.example .env.local
npm install
npm run dev
```

Open **`http://localhost:3000`** → click **Sign In** → login as `student1` / `campus123` (or `teacher1`, `librarian1`, `examctrl1`, `registrar1`, `head1`) → test the **Campus Copilot** widget right on the dashboard!

---

## 5. End-to-End P1 Implementation Roadmap (Sprint 1 → Sprint 6)

| Sprint | Rashni (`backend/`) | Rafiu (`frontend/`) | Srabon (`ai-service/` + Merge) |
|---|---|---|---|
| **Sprint 1 (DONE — Ready to Push!)** | 9-role OOP `User`, JWT Auth, `Department/Course/CourseOffering`, `ModuleRegistry`, `seed_cse` | Landing, Login, Register, Role-Aware Dashboard, Module Tiles, Copilot Widget | Root `.gitignore`, `docker-compose.yml`, FastAPI + `DjangoAPIClient` + `CampusCopilotFacade`, merge PRs → `dev` → `main` |
| **Sprint 2** | `apps/notices` (strict Role/BSc/MSc/Batch/Section/Course targeting), `apps/consultations` (teacher slots + booking) | Targeted Notice Board UI + Create Notice modal, Consultation Slots & Booking UI | PDF/PPT text extraction + OCR + `pgvector` chunking/embedding pipeline |
| **Sprint 3** | `apps/classroom` (auto-classrooms, stream, assignments, submissions), `apps/marks` (`Draft -> Explicit Publish -> Notify` + Manual Registrar Queue) | Smart Classroom UI (Stream, Classwork, Turn-in board), Marks Entry Grid + Publish/Registrar confirmation | **Submission Summary Agent** (turned-in/late/missing + teacher-approved nudge) + **Exact-Copy & Similarity Detector** |
| **Sprint 4** | `apps/knowledge` (PYQs, Senior Notes, Slides, Who-Taught-What, Verify, Points), `apps/library` (Seminar Library counts, Issue/Return, Unavailable/Never-Purchased Book Requests + Upvotes) | Knowledge Hub UI (Upload, Course Timeline, Search, Leaderboard), Seminar Library Catalog + Request/Upvote UI | **Content Curator Agent** (auto-tag + duplicate check) + **Study Tutor RAG** (course-grounded Q&A with slide/page citations) |
| **Sprint 5** | `apps/results` (External PDF/CSV adapter, Exam Controller Publish Order, Private Student Result + Marksheet PDF, Teacher Course Grade Alerts) | Exam Controller Review UI, **Private Student Profile Result Card + Clickable Semester/Backlog Popup** (`UI_SPECS.md`), Teacher Grade Sheet UI | **AI Result Extraction Agent** (reads Result PDFs with OCR, maps Student IDs & grades, generates Validation Report) |
| **Sprint 6** | `apps/alumni` (Registration, Student->Alumni conversion, Directory), Dynamic QR Attendance, Routine/Exam Schedule, Audit Logs | Alumni Portal & Directory, QR Attendance UI, Routine Calendar, Full **Campus Copilot** Drawer + PYQ Heatmap Chart | **Campus Copilot Orchestrator**, **PYQ Analyzer** (topic frequency heatmap), **Exam Prep Planner**, **Alumni Verification Agent** |
