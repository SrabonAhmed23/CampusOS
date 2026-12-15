# CampusOS: Master Project Plan
*3rd-Year OOP & OOAD Project | 3 Team Members | Web Application | Location: `E:\CampusOS`*

---

## 1. Project Overview & Lifecycle

**CampusOS** is a centralized, AI-powered campus operating system built first for the **CSE Department**, with modular space reserved for other departments and campus-wide services (Central Library, Hall & Meal Token, Transport, Medical Center, Accounts).

### Four-Stage Project Workflow
1. **Stage 1 — Supervisor Feature Approval (Current):** Present the 310-feature catalog (`CampusOS_Feature_List.docx`) to the supervisor and finalize the approved P1 scope.
2. **Stage 2 — Project Proposal & OOAD Design:** Write the formal proposal including Problem Statement, Objectives, Approved Scope, OOP Architecture, and OOAD Diagrams (Use Case, Class, Sequence, Activity, State Machine, Component, Deployment, ERD).
3. **Stage 3 — Implementation (14 Weeks / 7 Sprints):** Build, test, and deploy the web app in `E:\CampusOS`.
4. **Stage 4 — Final Presentation & Showcase:** Deliver the live deployed app, OOAD diagrams, 3–5 minute recorded demo video, interactive feature tour, and final report.

---

## 2. Final Technology Stack

| Layer | Technology | Why it fits a 3-person team |
|---|---|---|
| **Frontend (Web App)** | **Next.js 15 (App Router) + TypeScript + Tailwind CSS + shadcn/ui** | Works on every OS/browser (no separate iOS/Android build), responsive, PWA-ready, free hosting on Vercel |
| **Core Backend** | **Django 5 + Django REST Framework + SimpleJWT** | Strong OOP class-based architecture, built-in auth & ORM, **free Django Admin** for quick Staff/Registrar/Librarian/Admin operations |
| **AI & Agent Service** | **FastAPI + LangGraph + Gemini API (free tier)** | Python-native AI stack, clean multi-agent orchestration, supports OCR/PDF parsing and RAG |
| **Database** | **PostgreSQL 16 + pgvector** | Single database for both relational records and AI vector embeddings |
| **Background Workers** | **Redis + Celery** | Runs heavy/async tasks: PDF OCR, embeddings, similarity checks, scheduled notifications |
| **File Storage** | Local `media/` (dev) → Supabase Storage / Cloudinary (prod) | Free tier for slides, notes, PYQs, result PDFs, and assignment submissions |
| **Deployment** | Vercel (Frontend) + Render/Railway (Backend & AI) + Neon/Supabase (PostgreSQL) | 100% free student-friendly hosting |

---

## 3. System Architecture (Permission-Aware Agentic AI)

```mermaid
flowchart LR
    UI["Browser: CampusOS Web App (Next.js)"] -- "REST API + JWT" --> API["Django Core API (OOP Modular Monolith)"]
    UI -- "Streaming Chat (SSE)" --> AI["AI Agent Service (FastAPI + LangGraph)"]
    AI -- "Tool Calls with User's JWT" --> API
    API --> DB[("PostgreSQL + pgvector")]
    AI --> DB
    API --> Q[("Redis Queue")]
    Q --> W["Celery Workers: OCR, Embeddings, Copy Check, Alerts"]
    W --> DB
    AI --> LLM["Gemini API"]
    EXT["External Result System (PDF/CSV)"] --> AI
    API --> FS[("File Storage")]
```

### Core Architectural Rules
- **Permission-Aware AI:** AI agents never bypass security to query user data directly. Every tool call passes the logged-in user's JWT to the Django API, so a student's agent can never view another student's result or edit marks.
- **Human-in-the-Loop Approval:** Any AI action that writes or notifies (publishing results, nudging missing students, posting notices, creating purchase proposals) generates a draft/approval card that a human must approve first.
- **Modular Expansion:** A `Module` registry controls which modules are active per department. Unbuilt modules (Hall Token, Central Library, Transport, Medical, Other Departments) appear as "Coming Soon" tiles ready to plug in without rewriting the core.

---

## 4. Core Functional Scope (Approved P1 Target)

### A. Platform Core & Roles
- Unified login with Role + Attribute-Based Access Control (`Department`, `Program: BSc/MSc/PhD`, `Batch`, `Section`, `CourseOffering`).
- Roles: **Student, Teacher, Staff, Alumni, Librarian, Exam Controller, Registrar, Dept. Head, Super Admin**.
- Role-specific "Today" dashboards, audit logging of sensitive actions, and the Module Registry.

### B. Targeted Notice Board & Communication
- Central digital notice board where Staff, Registrar, Head, and Teachers can post.
- **Strict Audience Targeting:** Filter by Role, Program (BSc/MSc/PhD), Batch, Section, or Course. A BSc-only or student-only notice **will not** notify teachers or MSc students.
- Urgent pinning, scheduled publish/expiry, PDF/image attachments, and in-app notification center.

### C. Marks Entry & Explicit Publish Workflow
- Teachers enter marks (CT, quiz, assignment, lab, mid, attendance) via grid or CSV.
- **Draft vs. Published:** Entering marks keeps them hidden in `Draft`. Students are notified **only when the teacher explicitly clicks Publish**.
- **Manual Registrar Mode:** Optionally routes a ready-made notice draft to the Registrar/Office to post on the notice board (bridging manual and fully automated workflows).
- Post-publish amendments require a logged reason and automatically re-notify affected students.

### D. Existing Result System Integration + AI Extraction Agent
- Does **not** remake the university's existing result-making system. Instead, integrates via an adapter (PDF/CSV import).
- **Result Extraction Agent:** Uses OCR + table parsing to extract Student IDs, courses, grades, and GPAs from exported result PDFs, cross-checks against enrollments, and prepares a validation report.
- **Exam Controller Publish Order:** Results go live only when the Exam Controller approves and orders publication.
- **Privacy & Notifications:**
  - Each **student** sees only their own result + downloadable marksheet privately on their profile (no public sheet exposing everyone's grades).
  - Each **teacher** who taught in that semester is notified with the courses they taught and the grades of every student in those courses.

### E. Smart Classroom (Beyond Google Classroom)
- Classrooms are **auto-created** from Course Offerings and enrollments (no manual join codes).
- Stream, slides/materials, assignments, due dates, turn-in status board, rubrics, and automatic syncing into the Marks module.
- **Submission Summary Agent:** Summarizes turned-in, late, and missing counts/names and offers a one-click (teacher-approved) nudge to missing students.
- **Exact-Copy & Similarity Detection:** Automatically flags identical or near-duplicate files submitted by two or more students.
- **Auto-Archive:** At semester end, slides and approved materials flow into the Central Knowledge Hub.

### F. Teacher Consultation Hours
- Teachers set weekly office/consultation time slots.
- Students book slots with their query/topic; both sides receive reminders and cancellation alerts.

### G. Central Knowledge Hub
- PYQs, senior notes, and previous lecture slides organized by **Course → Semester → Teacher** ("Who taught what" timeline).
- Teacher Verified badge, contribution points & leaderboard, material request board, OCR for scanned PDFs, and semantic search.
- **Content Curator Agent** (auto-tags & checks duplicates on upload) + **PYQ Analyzer Agent** (topic-frequency heatmap & repeated questions).

### H. Department Seminar Library
- Dedicated Seminar Library section per department.
- Librarian enters books and copy-level inventory (total / available / issued counts), issue/return tracking, due reminders.
- **Unavailable & Never-Purchased Book Requests:** Students can request out-of-stock books (hold queue) or **never-purchased books** (with upvotes from other students), automatically notifying the Librarian.

### I. Alumni Network
- Graduate registration (Student ID, batch, passing year, certificate upload) + **Alumni Verification Agent** (OCR + record cross-check → Admin approval).
- Automatic Student → Alumni conversion on graduation preserving history/contributions; searchable Alumni Directory and referral board.

### J. Campus Copilot (Multi-Agent Hub)
- Single chat interface routing requests by role to specialist agents: **Study Tutor (RAG with slide/page citations)**, **Exam Prep Planner**, **Submission Summary Agent**, **Result Extraction Agent**, **Content Curator**, and **PYQ Analyzer**.

---

## 5. OOP Architecture & OOAD Deliverables

Because this is an **OOP & OOAD course project**, the codebase and proposal explicitly demonstrate OOP design:

| OOP Concept / Pattern | Implementation in CampusOS |
|---|---|
| **Inheritance & Polymorphism** | Abstract `BaseUser` → `Student`, `Teacher`, `Alumni`, `Staff`, `Librarian`, `ExamController` |
| **Encapsulation** | `MarksSheet` hides raw fields behind `publish()`, `amend(reason)`, and `get_student_mark(student)` |
| **State Pattern** | `MarksSheet` (`Draft` → `Published` → `Amended`); `BookCopy` (`Available` → `Issued` → `Overdue`) |
| **Observer Pattern** | `NotificationDispatcher` triggers targeted alerts when Marks, Results, Notices, or Book Requests fire |
| **Strategy Pattern** | `AudienceTargetingStrategy` (by Role / Program / Batch / Course) and `GradingPolicyStrategy` (best-N CT) |
| **Adapter Pattern** | `ResultSystemAdapter` (PDF/CSV/API) integrates external university result exports |
| **Factory Pattern** | `ResourceFactory` instantiates `SlideResource`, `NoteResource`, `PYQResource`, `LabResource` |
| **Command Pattern** | AI Agent tool invocations wrapped as approvable, auditable `AgentCommand` objects |
| **Facade Pattern** | `CampusCopilot` provides one unified chat entry point over all specialist agents |

### OOAD Diagrams Checklist
- **For Project Proposal:** Use Case Diagram + Tabular Use Case Descriptions (Publish Marks, Publish Result, Request Book, Submit Assignment), Class Diagram, Sequence Diagrams (Result Publishing, Marks Publish), Activity Diagrams (Library Book Request, Alumni Verification), State Machine Diagram (Marks Lifecycle), Component Diagram, ER Diagram.
- **For Final Presentation:** Architecture Diagram, Key OOAD Diagrams (Use Case, Class, Sequence, State, ERD), Deployment Diagram, **3–5 min Recorded Demo Video**, Live Deployed App + QR Code, and Interactive Feature Tour.

---

## 6. Core Database Design (ERD)

```mermaid
erDiagram
    DEPARTMENT ||--o{ PROGRAM : offers
    DEPARTMENT ||--o{ COURSE : owns
    DEPARTMENT ||--o{ LIBRARY_BOOK : stocks
    PROGRAM ||--o{ BATCH : has
    BATCH ||--o{ STUDENT : contains
    USER ||--o| STUDENT : is
    USER ||--o| TEACHER : is
    USER ||--o| ALUMNI : is
    STUDENT ||--o| ALUMNI : converts_to
    COURSE ||--o{ COURSE_OFFERING : taught_as
    TEACHER ||--o{ COURSE_OFFERING : teaches
    TEACHER ||--o{ CONSULTATION_SLOT : sets
    CONSULTATION_SLOT ||--o{ CONSULTATION_BOOKING : booked_by
    COURSE_OFFERING ||--o{ ENROLLMENT : has
    COURSE_OFFERING ||--o{ CLASSROOM_POST : contains
    COURSE_OFFERING ||--o{ ASSESSMENT : evaluates
    ASSESSMENT ||--o{ MARK_ENTRY : records
    CLASSROOM_POST ||--o{ SUBMISSION : receives
    COURSE_OFFERING ||--o{ RESOURCE : archives
    RESOURCE ||--o{ RESOURCE_CHUNK : embedded_as
    RESULT_BATCH ||--o{ STUDENT_RESULT : publishes
    LIBRARY_BOOK ||--o{ BOOK_COPY : has
    LIBRARY_BOOK ||--o{ BOOK_REQUEST : requested_for
    USER ||--o{ NOTICE : posts
    USER ||--o{ AGENT_ACTION_LOG : triggers
    MODULE_REGISTRY {
        string code
        string name
        bool enabled
    }
```

---

## 7. Team Role Split (3 Members)

| Member | Primary Ownership | End-to-End Secondary Ownership (for Viva) |
|---|---|---|
| **Member A — Frontend & UX Lead** | Next.js App Router, Tailwind/shadcn UI, Figma wireframes, Role Dashboards, Classroom UI, Copilot Chat UI | **Targeted Notice Board** (Frontend + Backend + Tests) |
| **Member B — Backend & Database Lead** | Django OOP Models, RBAC/JWT Auth, Marks Draft/Publish + Registrar Queue, Result Integration APIs, Consultation Hours, Deployment | **Seminar Library Module** (Book inventory + Request/Upvote flow) |
| **Member C — AI & OOAD Lead** | FastAPI + LangGraph, PDF OCR/Ingestion + pgvector, Result Extraction Agent, Study Tutor RAG, Submission Summary + Exact-Copy Check, PYQ Analyzer | **Alumni Verification & Directory** + OOAD Diagram Maintenance |

*Every member reviews PRs from teammates and participates in bi-weekly sprint demos so all three can defend any module in the viva.*

---

## 8. 14-Week Sprint Schedule (7 Sprints × 2 Weeks)

| Sprint | Weeks | Frontend (A) | Backend (B) | AI & OOAD (C) | Milestone |
|---|---|---|---|---|---|
| **S1** | 1–2 | Figma wireframes, Next.js setup, Auth & Role layouts | Repo, PostgreSQL/Docker, OOP User/Dept/Course/Offering models, JWT | Proposal OOAD diagrams, FastAPI + Gemini + LangGraph PoC | **Proposal & Diagrams Approved; Login Works** |
| **S2** | 3–4 | Role Dashboards, Targeted Notice Board UI, Consultation UI | Notice Board APIs (with strict targeting), Consultation Slots API, Seed Data | PDF/PPT Extraction + OCR + pgvector ingestion pipeline | Core Portal & Notices Live |
| **S3** | 5–6 | Smart Classroom UI (Stream, Classwork, Submissions), Marks Grid UI | Classroom & Assignment APIs, Marks Draft/Publish + Registrar Queue | **Submission Summary Agent + Exact-Copy/Similarity Detector** | Classroom & Marks Publish Demo |
| **S4** | 7–8 | Knowledge Hub UI (Upload, Who-Taught-What, Search), Seminar Library UI | Knowledge Hub APIs (Verify, Points), Seminar Library + Book Requests | **Content Curator Agent + Study Tutor RAG (with citations)** | **Mid-Term Demo** |
| **S5** | 9–10 | Exam Controller Result Review UI, Private Student Result/Marksheet UI | Result Integration Adapter, Exam Controller Publish Flow, Teacher Grade Alerts | **Result Extraction Agent (PDF → Structured Draft + Validation)** | Result Integration Demo |
| **S6** | 11–12 | Alumni Pages, Copilot Streaming Chat UI, "Coming Soon" Module Tiles | Alumni Conversion & Verification APIs, Module Registry, Audit Logs, Attendance QR | **Campus Copilot Orchestrator + PYQ Analyzer + Exam Planner + Alumni Verification Agent** | **Feature Freeze** |
| **S7** | 13–14 | UI Polish, Guided Feature Tour, Responsive/Accessibility fixes | Cloud Deployment (Vercel + Render + Supabase), Integration Tests, Demo Data | AI Eval Tests, Prompt Guardrails, **Demo Video & Presentation Slides** | **Final Defense & Live Demo** |

---

## 9. Key REST & AI Endpoints

| Module | Key Endpoints |
|---|---|
| **Auth & Core** | `POST /api/auth/register`, `/login`, `/refresh`, `GET /api/me`, `GET /api/modules` |
| **Notices** | `GET/POST /api/notices` (filtered by user's role/program/batch/section/course), `POST /api/notices/{id}/ack` |
| **Marks** | `POST /api/assessments/{id}/marks` (Draft), `POST /api/assessments/{id}/publish` (triggers notify + optional Registrar queue), `PATCH /api/marks/{id}/amend` |
| **Results** | `POST /api/results/import` (PDF/CSV), `POST /api/results/{batch_id}/publish` (Exam Controller only), `GET /api/results/my`, `GET /api/results/my-courses` (Teacher) |
| **Classroom** | `GET /api/classrooms`, `POST /api/classrooms/{id}/assignments`, `POST /api/assignments/{id}/submit`, `GET /api/assignments/{id}/integrity-report` |
| **Consultation** | `GET/POST /api/consultations/slots`, `POST /api/consultations/slots/{id}/book` |
| **Knowledge Hub** | `GET /api/courses/{code}/offerings` ("who taught what"), `GET/POST /api/resources`, `POST /api/resources/{id}/verify` |
| **Seminar Library** | `GET/POST /api/library/books`, `POST /api/library/issue`, `POST /api/library/requests` (unavailable/never-purchased + upvote) |
| **Alumni** | `POST /api/alumni/apply`, `POST /api/alumni/verifications/{id}/approve`, `GET /api/alumni/directory` |
| **AI Service** | `POST /ai/chat` (Campus Copilot SSE), `POST /ai/results/extract`, `POST /ai/assignments/{id}/summarize`, `POST /ai/ingest/{resource_id}`, `GET /ai/pyq/{course}/heatmap` |

---

## 10. Monorepo Structure (`E:\CampusOS`)

```text
E:\CampusOS
├── frontend/                  # Next.js 15 + TypeScript + Tailwind + shadcn/ui
├── backend/                   # Django 5 + DRF (OOP modular apps)
│   └── apps/
│       ├── accounts/          # BaseUser, Student, Teacher, Alumni, Staff, RBAC
│       ├── departments/       # Department, Program, Batch, Course, CourseOffering
│       ├── notices/           # Targeted Notice Board & NotificationDispatcher
│       ├── classroom/         # Auto-classrooms, Classwork, Submissions, Copy Check
│       ├── marks/             # Draft/Publish Marks, Registrar Queue, Grading Strategies
│       ├── results/           # External Result Adapter, Exam Controller Publish, Marksheet
│       ├── consultations/     # Teacher Office Hours & Student Bookings
│       ├── knowledge/         # PYQs, Notes, Slides, Verification, Points
│       ├── library/           # Department Seminar Library, Copies, Requests/Upvotes
│       ├── alumni/            # Registration, Verification, Directory
│       └── modules/           # ModuleRegistry (Hall, Central Library, Transport placeholders)
├── ai-service/                # FastAPI + LangGraph + Gemini
│   ├── agents/                # copilot, result_extractor, submission_summarizer, tutor, curator, pyq, planner, alumni_verifier
│   ├── tools/                 # Permission-aware Django API wrappers
│   └── ingestion/             # PDF/PPT parser, OCR, chunker, pgvector embeddings
├── docs/                      # Feature List, Project Plan, Proposal, OOAD Diagrams, Slides
└── docker-compose.yml         # PostgreSQL (pgvector) + Redis
```

---

## 11. Local Setup Checklist (Before Sprint 1 Coding)

- [x] **Git** — already installed
- [ ] **Node.js 22 LTS** — install from `nodejs.org`
- [ ] **Python 3.12** — install from `python.org` (tick *"Add Python to PATH"*)
- [ ] **Docker Desktop** — install from `docker.com` *(or use free Supabase/Neon cloud PostgreSQL + Upstash Redis)*
- [ ] **Gemini API Key** — free key from `aistudio.google.com`
- [ ] **GitHub Private Repo** — `main` (stable) ← `dev` ← `feature/<task>` with PR reviews
