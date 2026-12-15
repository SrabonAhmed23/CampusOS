# Campus Management System: Feature & Agentic AI Blueprint
*Focus: CSE department first, built so other departments and campus services can plug in later*

---

## 1. Design idea: one central platform, many modules

Build it as a **central core with pluggable modules**. Model "Department" as a first-class entity from day one, even though only CSE is active. Adding EEE, BBA, or the Library later then becomes *configuration plus a new module*, with no rewrite.

```mermaid
flowchart TD
    subgraph Core["Central Core (shared by all)"]
        A["Identity & SSO / Roles"]
        B["Department & Program Registry"]
        C["Notification Hub"]
        D["File Storage & Search"]
        E["AI Agent Platform"]
        F["Audit Logs & Analytics"]
    end
    subgraph CSE["CSE Department (fully built)"]
        G["Academics"]
        H["Central Knowledge Hub"]
        I["Alumni Network"]
        J["Thesis & Projects"]
        K["Career & CP Tracker"]
    end
    subgraph Future["Reserved Modules (future)"]
        L["Library"]
        M["Hall & Meal Token"]
        N["Transport"]
        O["Accounts & Payments"]
        P["Medical Center"]
        Q["Other Departments"]
    end
    Core --> CSE
    Core -.-> Future
```

### User roles / portals
| Portal | Who | Key powers |
|---|---|---|
| **Student** | Current students | Courses, notes hub, results, attendance, AI tutor, career tools |
| **Teacher** | Faculty | Course management, verify uploaded notes, grading, AI teaching assistant |
| **Alumni** | Graduates (verified) | Directory, mentoring, job referrals, events, give back content |
| **Staff** | Office / lab staff | Notices, lab bookings, records, routine handling |
| **Dept. Admin / Head** | Chairman, coordinators | Approvals, analytics, routine, alumni verification |
| **Super Admin** | Central IT | Departments, modules, roles, system config |
| *Reserved* | Librarian, Hall Provost, Recruiter, Guest | Enabled when those modules launch |

> [!TIP]
> Use **Role-Based + Attribute-Based Access Control** (role + department + batch + course). Example: "Teacher of CSE-3101 in Spring 2026 can edit marks only for that offering." The AI agents need the same rules later.

---

## 2. Core features (CSE department)

### 2.1 Central Knowledge Hub (the main feature)
| Feature | Details |
|---|---|
| **Previous Year Questions (PYQ)** | Organized by Course → Year → Exam type (Mid/Final/CT/Lab). Scanned PDFs are OCR'd so they become searchable |
| **Senior Notes** | Uploaded by students and alumni. Tagged by course, topic, and the teacher who taught it that semester |
| **Lecture Slides Archive** | Slides from previous semesters, linked to the **course offering** (course + semester + teacher) |
| **"Who taught what" history** | Timeline per course: *CSE-2201 → Spring '23: Dr. X, Fall '23: Mr. Y…*, plus each offering's materials, syllabus, and question style |
| **Teacher Verified badge** | Teachers can mark content as verified/recommended |
| **Version control** | Re-uploads of better notes keep history (like Git for notes) |
| **Contribution points & leaderboard** | Gamifies seniors sharing content. Badges show on profiles and alumni pages |
| **Semantic search** | Search "Dijkstra negative edge proof" and get the matching page inside a PDF, not just a file name |
| **Request board** | "Need CSE-3207 2022 Final" requests that seniors or alumni can fulfil |
| **Lab manuals & code repo** | Lab tasks with reference solutions (released after deadline) |

### 2.2 Academics
- Course catalog, prerequisites, curriculum per batch
- Course registration & advising
- Class routine / timetable (auto-generated, see AI section)
- Attendance: QR code + geofence, or teacher's app
- Assignments & lab submissions, with an auto-judge for code
- Marks, CT, results, CGPA calculator & transcript view
- Anonymous course & teacher evaluation
- Exam seat plan & invigilation duty roster

### 2.3 Alumni module
**Registration & verification flow:**
```mermaid
flowchart LR
    A["Graduate signs up"] --> B["Enters Student ID, Batch, Passing Year"]
    B --> C{"Matches dept records?"}
    C -- Yes --> D["Auto-verify + upload certificate"]
    C -- No/Unclear --> E["AI Verification Agent checks docs"]
    E --> F["Admin / Teacher approval"]
    D --> G["Alumni account active"]
    F --> G
    G --> H["Student account converted, history preserved"]
```
- **Automatic status transition:** when a student graduates, their account converts to Alumni and keeps their uploads, points, and history
- Alumni directory (filter by company, country, batch, skill)
- Mentorship program, job/internship referrals, alumni talks & events
- "Where are they now" map, success stories
- Donations/scholarship fund (future, with Accounts module)

### 2.4 Thesis & Projects
- Supervisor list with research interests and available slots
- Proposal submission → supervisor allocation → progress logs → final submission
- Archive of all past theses and projects (searchable, prevents duplicate topics)
- Plagiarism & similarity check against the department archive

### 2.5 Career & Skills (CSE-specific)
- **Competitive programming tracker:** pulls Codeforces, AtCoder, LeetCode, and CodeChef ratings via public APIs. Department leaderboard, contest calendar
- GitHub project showcase on student profile
- Job/internship board (posted by alumni and companies)
- Resume builder (auto-filled from academic record + projects + CP stats)
- Placement statistics dashboard

### 2.6 Communication & Community
- Notice board with targeting (by batch, section, course) and push/email/SMS notifications
- Course-wise discussion forum (Q&A style, upvotes, accepted answers)
- Real-time chat / course groups
- Events & clubs (programming club, hackathons, IUPC registrations)
- Complaint & feedback box with tracking

### 2.7 Resources
- Lab, room, and projector booking
- Lab equipment inventory
- Department calendar (academic + events + exams)

---

## 3. Agentic AI: what it is and where to use it

### Chatbot vs RAG vs Agentic AI
| Level | What it does | Example |
|---|---|---|
| **Chatbot** | Answers from general knowledge | "What is a B-tree?" |
| **RAG** (Retrieval-Augmented Generation) | Answers using *your* department's documents, with citations | "Explain B-tree as Dr. X taught in CSE-2201 slides" |
| **Agentic AI** | **Plans multi-step tasks, calls tools/APIs, remembers context, takes actions** (with human approval where needed) | "Make me a 10-day exam plan for CSE-2201 based on PYQ trends, put it in my calendar, and quiz me daily" |

An **agent** = LLM + **Tools** (your system's APIs) + **Memory** + **Planning loop** + **Guardrails**.

### 3.1 Multi-agent architecture

```mermaid
flowchart TD
    U["User (Student / Teacher / Alumni / Admin)"] --> O["Campus Copilot (Orchestrator Agent)"]
    O --> A1["Study Tutor Agent"]
    O --> A2["PYQ Analyzer Agent"]
    O --> A3["Teaching Assistant Agent"]
    O --> A4["Academic Advisor Agent"]
    O --> A5["Career & Mentor Agent"]
    O --> A6["Admin Ops Agent"]
    O --> A7["Content Curator Agent"]
    A1 & A2 & A3 & A4 & A5 & A6 & A7 --> T["Tool Layer (MCP servers / APIs)"]
    T --> DB[("PostgreSQL + pgvector")]
    T --> FS[("File Store: notes, slides, PYQs")]
    T --> EXT["External: Codeforces, arXiv, Calendar, Email"]
    O --> G["Guardrails: RBAC, approval gates, audit log"]
```

A single **Campus Copilot** chat is the entry point. It understands the request and routes it to a specialist agent. Each agent only gets the tools and data the *logged-in user* is allowed to access.

### 3.2 Agents by segment

#### 🎓 Student segment
| Agent | What it does (multi-step) | Tools it uses | Autonomy |
|---|---|---|---|
| **Study Tutor Agent** | Answers questions **from the department's own slides, notes, and PYQs** with page citations. Explains in Bangla or English, generates quizzes/flashcards, tracks weak topics in memory | Vector search, quiz generator, progress DB | Full (read-only) |
| **Exam Prep Planner** | Reads exam date → analyzes PYQ topic frequency → checks your weak topics → builds a day-by-day plan → adds it to your calendar → sends daily quizzes | PYQ Analyzer, calendar API, notification API | Asks before writing to calendar |
| **Code Mentor (Lab) Agent** | Runs student code in a sandbox against test cases, **gives hints, not answers**, explains errors and complexity | Code sandbox (Judge0), test DB | Full |
| **Academic Advisor Agent** | Plans course registration (prerequisites, credit load), predicts CGPA scenarios ("what if I get B+ in 3 courses?"), warns about attendance shortfall | Results API, curriculum DB, attendance API | Recommends only |
| **Career Agent** | Resume review against a job description, skill-gap analysis (transcript + CP rating + GitHub), learning roadmap, **mock interview (voice)** | Profile DB, CP APIs, job board | Full |
| **Thesis Research Agent** | Literature search (arXiv/Semantic Scholar), finds similar past theses in the archive, suggests matching supervisors, drafts the proposal outline | arXiv API, thesis archive, faculty profiles | Full (read-only) |

#### 👨‍🏫 Teacher segment
| Agent | What it does | Human-in-loop |
|---|---|---|
| **Question Paper Generator** | Builds a question set from syllabus + past papers, balanced by Bloom's taxonomy and CO/PO mapping (useful for OBE accreditation), avoids repeating recent questions | Teacher edits & approves |
| **Grading Assistant** | Auto-grades code (test cases) and short answers with a rubric, writes personalized feedback, flags suspicious similarity | Teacher finalizes marks |
| **Course Insight Agent** | "Which topics did my section struggle with?" Analyzes quiz results, tutor-chat questions, and evaluations, then summarizes | Read-only report |
| **Content Assistant** | Converts lecture slides to summaries, MCQs, and lab tasks. Drafts notices | Teacher publishes |

#### 🎓 Alumni segment
| Agent | What it does |
|---|---|
| **Alumni Verification Agent** | Cross-checks submitted ID, batch, certificate (OCR) against dept records, scores confidence, routes uncertain cases to admin |
| **Mentor Matchmaking Agent** | Matches students with alumni by career goal, skills, company, and location. Drafts intro messages and proposes meeting slots |
| **Referral/Job Agent** | Alumni paste a job description → agent shortlists matching students (who opted in) → alumni approve sharing |

#### 🏢 Admin / Head / Staff segment
| Agent | What it does |
|---|---|
| **Routine & Scheduling Agent** | Generates class routines, exam schedules, and seat plans using a **constraint solver** (Google OR-Tools) driven by natural language: "No classes for 4th year on Thursday after 2pm" |
| **Analytics Agent (Text-to-SQL)** | Head asks: *"Show students with attendance < 60% in 3rd year"* or *"Pass rate trend of CSE-2101 over 5 years"* → agent writes safe read-only SQL → charts |
| **Early-Warning Agent** (runs in background) | Weekly scan of attendance + CT marks → identifies at-risk students → notifies their advisor with a suggested action |
| **Complaint Triage Agent** | Classifies complaints, sets priority, routes to the right person, drafts replies |
| **Notice Agent** | Turns a rough instruction into a formal notice (Bangla/English), targets the right audience, schedules it |

#### 📚 Knowledge Hub (background agent)
| Agent | What it does |
|---|---|
| **Content Curator Agent** | Runs on every upload: OCR → detects course/topic/year → suggests tags → finds duplicates → quality score → checks for inappropriate or copyrighted content → queues for teacher verification |
| **PYQ Analyzer Agent** | Splits scanned papers into individual questions, tags topics, builds a **topic frequency heatmap** per course, highlights frequently repeated questions |

#### 🔮 Future modules (agents ready to plug in)
| Module | Agent idea |
|---|---|
| **Hall & Meal Token** | Meal demand prediction to reduce food waste. Token booking by chat ("Book lunch tokens for tomorrow") |
| **Library** | Book recommendations from your current courses, availability check, auto-reserve, due-date reminders |
| **Transport** | Bus route ETA & seat demand forecasting |
| **Accounts** | Fee status queries, payment reminders, scholarship eligibility checker |

### 3.3 Important AI engineering points
> [!IMPORTANT]
> **Permission-aware AI:** the agent must act *as the user*, with that user's permissions. A student's agent must never be able to call "edit marks" or read another student's results. Enforce this in the tool layer, not in the prompt.

- **RAG pipeline:** PDF/slides → OCR (for scans) → chunking → embeddings → pgvector, with metadata (course, teacher, semester, type) for filtered retrieval
- **Citations:** every AI answer links to the source slide/page, which builds trust and reduces hallucination
- **Human-in-the-loop:** any *write* action (publishing, grading, emailing, calendar changes) needs a confirmation step
- **Memory:** short-term (conversation) + long-term (weak topics, career goals, preferences)
- **Audit log:** store every agent action and tool call (who, what, when)
- **MCP (Model Context Protocol):** expose your campus APIs as MCP servers so any LLM or agent framework can use them. This matches current industry practice and makes adding new modules or agents easy
- **Evaluation:** keep a test set of questions per course to measure answer accuracy
- **Cost control:** cache frequent answers, use a small/cheap model for routing and a larger model only for complex tasks

---

## 4. Other modern features worth adding
| Feature | Why |
|---|---|
| **Semantic + full-text search** across the platform | Find anything by meaning |
| **PWA / mobile app** with offline notes | Students read notes without internet |
| **Bangla + English** UI and AI | Local accessibility |
| **Voice assistant** | Mock interviews, hands-free queries |
| **Verifiable digital certificates** (W3C Verifiable Credentials / QR-verified) | Alumni share tamper-proof certificates with employers |
| **Real-time notifications** (WebSocket + push) | Instant notices and result alerts |
| **Gamification** | Points, badges, streaks for contributions and study |
| **Personalized dashboard** | Today's classes, deadlines, AI suggestions |
| **Dark mode & accessibility (WCAG)** | Modern UX |
| **Analytics dashboards** | Data-driven department decisions, OBE accreditation reports |

---

## 5. Suggested tech stack
| Layer | Recommendation |
|---|---|
| Frontend | **Next.js + TypeScript + Tailwind + shadcn/ui** (PWA enabled) |
| Mobile (optional) | Flutter or React Native |
| Backend (core) | **NestJS** or **Django/FastAPI** as a *modular monolith* (each module is a separate package, easy to split later) |
| AI service | **Python FastAPI** + **LangGraph** or **Google ADK** for agents |
| LLM | Gemini / GPT / Claude via API, or open models (Llama, Qwen) via Ollama for low cost |
| Database | **PostgreSQL + pgvector** (relational + vector in one DB) |
| Cache / Queue | Redis + Celery/BullMQ (background agents, OCR jobs) |
| File storage | MinIO / S3 |
| Search | Meilisearch or PostgreSQL full-text search |
| Auth | **Keycloak** (SSO, roles, multi-department) or Auth.js |
| Code sandbox | Judge0 |
| Scheduling solver | Google OR-Tools |
| DevOps | Docker Compose → GitHub Actions CI/CD |

### Key data model (gives you the "who taught what" feature)
```
Department ─┬─ Program ── Batch ── Student
            ├─ Course ── CourseOffering (semester, year, teacher, section)
            │                 └── Resource (type: slide|note|PYQ|lab, uploader, verified_by, version)
            ├─ Teacher
            └─ Alumni (linked to former Student record)
```
Link every resource to a **CourseOffering**, not just a Course. That one link gives you the semester and teacher history for every material.

---

## 6. Phased roadmap
| Phase | Scope | Outcome |
|---|---|---|
| **1. Foundation** | Auth & roles, department registry, courses, offerings, profiles, notices | Working central core |
| **2. Knowledge Hub** | Uploads, PYQ, slides, "who taught what", search, verification, points | Main USP live |
| **3. Academics + Alumni** | Attendance, results, assignments, alumni registration & directory | Full CSE portal |
| **4. AI layer 1 (RAG)** | Study Tutor with citations, Content Curator, PYQ Analyzer | Intelligent knowledge base |
| **5. AI layer 2 (Agents)** | Copilot orchestrator, Exam Planner, Advisor, Teaching Assistant, Mentor Matching, Analytics agent | True agentic system |
| **6. Expansion** | Library, Hall token, other departments | Campus-wide platform |

> [!WARNING]
> **Risks to address in your design/report:** student data privacy, academic integrity (AI giving direct answers), AI hallucination (use citations + teacher verification), copyright of teachers' slides (get permission or set teacher-controlled visibility), and LLM API cost.

---

## 7. Standout points for presentation/defense
1. **Institutional memory:** knowledge is passed from senior to junior and from alumni to students, so it is not lost each batch
2. **Department-grounded AI tutor** that answers from *your own teachers'* material with citations
3. **Multi-agent system with human-in-the-loop** and permission-aware tool access
4. **PYQ trend analytics** and personalized exam planning
5. **Alumni lifecycle:** automatic student → alumni transition with mentoring and referrals
6. **Future-proof modular architecture:** Library, Hall, and other departments plug in without a rewrite
