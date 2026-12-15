# Project Proposal: CampusOS
*An AI-Powered, Modular Campus Management Operating System (CSE Department Edition)*

| Field | Details |
|---|---|
| **Project Title** | **CampusOS** — Central Campus Management System with Agentic AI |
| **Course / Level** | 3rd Year OOP / OOAD Project |
| **Target Department** | Department of Computer Science and Engineering (CSE) *(with modular expansion for other departments & campus services)* |
| **Platform** | Cross-Platform Web Application (Accessible on any Desktop, Android, or iOS browser) |
| **Team Size** | 3 Members *(Member A: Frontend & UX, Member B: Backend & DB, Member C: AI & OOAD)* |
| **Team Members** | `[Name 1 — ID]`, `[Name 2 — ID]`, `[Name 3 — ID]` |
| **Supervisor** | `[Supervisor Name, Designation, Dept. of CSE]` |
| **Date** | December 2026 |

---

## 1. Introduction

Modern university departments rely on a patchwork of disconnected tools: physical notice boards, informal Facebook/WhatsApp groups, Google Classroom, spreadsheets for marks, separate legacy websites for exam results, and paper registers in Seminar Libraries. While each tool solves one isolated task, none of them share data or preserve institutional memory from one semester to the next.

**CampusOS** is a centralized, web-based **Campus Management Operating System** designed using **Object-Oriented Programming (OOP)** and **Object-Oriented Analysis & Design (OOAD)** principles. Built first as a complete, production-ready system for the **Department of CSE**, its modular architecture reserves plug-in space for other departments and campus-wide services (Central Library, Hall & Meal Token System, Transport, Medical Center, and Accounts) so the university can expand without rewriting the core.

What makes CampusOS distinct from a conventional university portal is its **permission-aware Agentic AI layer**. Rather than offering a generic chatbot, CampusOS embeds specialized AI agents directly into academic workflows—such as extracting private student results from existing result PDFs, summarizing assignment turn-ins and flagging exact-copy submissions, curating senior notes and Previous Year Questions (PYQs), and tutoring students strictly from their own teachers' slides with page citations.

---

## 2. Problem Statement

Despite widespread internet access on campus, students, teachers, staff, librarians, and alumni face recurring operational and academic problems:

1. **Fragmented Platforms & Lost Institutional Memory:** Course slides, senior notes, and Previous Year Questions (PYQs) are scattered across personal Google Drives and chat groups. When a semester ends, students lose track of *which teacher taught which course in which semester* and what materials or question styles were used.
2. **Untargeted, Noisy Notices:** Physical notice boards are easy to miss, while digital group chats notify everyone regardless of relevance—meaning teachers receive student-only notices, and MSc students receive BSc-only notices.
3. **Uncontrolled Marks Sharing & Manual Bottlenecks:** Teachers often enter marks in spreadsheets before they are ready to share, or manually send lists to the Registrar/Office to hang on a notice board. There is no structured `Draft → Explicit Publish → Notify` workflow that bridges manual office processes and automated notifications.
4. **Privacy Gaps in Result Publishing:** Existing university result websites typically publish a single combined PDF showing every student's result publicly. Students lack a private personal marksheet portal, and course teachers are not automatically notified with the grade breakdown of the specific courses they taught.
5. **Limited Classroom Tooling:** Standard tools like Google Classroom operate in isolation per semester. Teachers must manually check who turned in assignments, manually chase missing students, and have no built-in way to detect exact-copy submissions or auto-archive slides into a permanent departmental repository.
6. **Unstructured Teacher Consultation:** Students have no central way to see a teacher's weekly consultation hours or book a query slot without interrupting classes or messaging informally.
7. **Seminar Library Visibility Gaps:** Each department maintains a Seminar Library, yet students cannot check live book availability online, and there is no formal mechanism to request unavailable or never-purchased books so the librarian knows what to procure next.
8. **Disconnected Alumni Network:** Once students graduate, their academic accounts disappear, breaking the link between passed-out seniors and current students for mentorship, referrals, and knowledge sharing.

---

## 3. Existing Ideas, Their Limitations & How CampusOS Solves Them

Several software tools and campus practices already address parts of this problem. Below is an analysis of existing solutions, their limitations, and how **CampusOS** directly overcomes them.

### 3.1 Existing Systems Analyzed
1. **Google Classroom / Microsoft Teams:** Popular for posting slides and collecting assignments, but each class is a disposable silo disconnected from department records, routines, results, and libraries.
2. **Traditional University ERP / LMS (e.g., Moodle, Banner, Custom Portals):** Focuses on static administrative records. Typically suffers from outdated UI, zero AI assistance, rigid workflows, and no senior-to-junior knowledge sharing or alumni continuity.
3. **Informal Social Media & Cloud Drives (Facebook Groups, WhatsApp, Google Drive):** Commonly used by students to share PYQs and notes, but completely unstructured—no search inside scanned PDFs, no teacher verification, no role/program targeting, and high risk of broken links.
4. **Existing University Result Website:** Computes and publishes official semester results, but usually distributes a public bulk PDF rather than private individual profiles and does not feed analytics back to course teachers.
5. **Manual / Paper-Based Seminar Library Registers:** Tracks books only at the desk; students cannot search stock remotely or formally signal demand for missing/unpurchased titles.

### 3.2 Comparative Analysis: Solving Existing Limitations

| Existing Solution | Key Limitations | How CampusOS Solves Them |
|---|---|---|
| **Google Classroom** | • Isolated per semester; materials vanish after the term<br>• Manual join codes<br>• No built-in turn-in summary agent or cross-semester copy check<br>• No marks-publish or Registrar workflow<br>• No consultation booking, library, or alumni link | • **Auto-created classrooms** from Course Offerings & enrollments<br>• **Auto-archives** slides into the Central Knowledge Hub<br>• **Submission Summary Agent** (turned-in/late/missing + teacher-approved nudges) & **Exact-Copy/Similarity Detection**<br>• Connected to Marks, Routine, Results, Consultation Hours & Library |
| **Informal Groups & Drives (FB / WhatsApp / Drive)** | • Unorganized files; hard to find past slides by teacher/semester<br>• Unverified, noisy, no audience filtering<br>• Scanned PYQs are not searchable | • **Central Knowledge Hub** linked to `CourseOffering` (*who taught what, when*)<br>• **Teacher Verified** badge + OCR + semantic search inside PDFs<br>• **Targeted Notice Board** (filter by Role, BSc/MSc/PhD, Batch, Section, Course) |
| **Existing Result Website** | • Public bulk PDF compromises student privacy<br>• Course teachers aren't notified of their course's grade sheet<br>• Rebuilding it from scratch is impractical | • **Integrates rather than rebuilds** via an Adapter<br>• **AI Result Extraction Agent** parses result PDFs → Exam Controller approves & orders publish<br>• **Private student profile** + downloadable marksheet; **automatic course-wise notification to teachers** |
| **Traditional ERP / Moodle** | • Static forms; no intelligent assistance or exam planning<br>• No Student → Alumni lifecycle<br>• Hard to add new campus modules | • **Permission-aware Campus Copilot** (Study Tutor RAG with citations, PYQ Analyzer, Exam Planner)<br>• **Automatic Student → Alumni transition** + AI Verification Agent<br>• **Modular Architecture** (`ModuleRegistry`) ready for Hall, Central Library, other depts |
| **Manual Seminar Library** | • No live online count of available/issued copies<br>• No way to request never-purchased books | • **Department Seminar Library** with copy-level live counts<br>• **Unavailable & Never-Purchased Book Request** board with student upvotes that notifies the Librarian |

---

## 4. Our Limitations

To keep the project realistic, transparent, and deliverable within one semester by a 3-member team, we acknowledge the following limitations:

1. **Single-Department Full Deployment (CSE Only in v1):** While the database and module registry are multi-department ready, only the **CSE Department** will be fully populated and operational in this phase. Other departments, Central Library, Hall & Meal Token, Transport, and Medical Center are included as architectural placeholders ("Coming Soon" modules).
2. **Dependency on External Result PDF/CSV Format:** Our Result Integration module relies on exported PDF/CSV files from the existing university result system. If the external system drastically changes its PDF table layout, the extraction adapter/prompt will need minor adjustment.
3. **AI Accuracy, Hallucinations & API Quotas:** Large Language Models (LLMs) can occasionally misinterpret complex queries or scanned tables, and free-tier APIs (Gemini API) have rate limits. We mitigate this using **strict source citations**, **human-in-the-loop approval** (Exam Controller approves extracted results; Teachers approve grades/nudges), and response caching.
4. **OCR Quality on Poor Scans:** Heavily blurred, skewed, or messy handwritten PYQs, mark sheets, or alumni certificates may yield lower OCR accuracy and require manual review.
5. **Internet Dependency & Limited Offline Mode:** Core web features and AI agents require an active internet connection. Full offline synchronization is outside the 3rd-year scope.
6. **Privacy & Ethical Exclusions:** Features like classroom face-recognition attendance and automated AI-plagiarism penalties are excluded from core P1 scope due to student privacy, consent, and fairness concerns (copy detection and AI indicators remain strictly *advisory* for the teacher).
7. **No Live Financial/Payment Gateway:** Online fee payments (bKash/Nagad/cards) and alumni monetary donations are deferred to future phases for security and compliance reasons.
8. **Scale of Testing:** Tested at departmental scale (~500–1,000 simulated users) on free cloud tiers (Vercel, Render, Supabase/Neon) rather than full university-wide load.

---

## 5. Proposed Features

CampusOS is organized into **10 core P1 modules** (built in this semester) plus a **Modular Expansion Layer** for future phases.

### 5.1 Core Modules (P1 Scope)
| Module | Key Features |
|---|---|
| **1. Core Identity & Modular Platform** | Single web login with Role + Attribute-Based Access Control (`Department`, `Program: BSc/MSc/PhD`, `Batch`, `Section`, `Course`). Roles: Student, Teacher, Alumni, Staff, Librarian, Exam Controller, Registrar, Dept. Head, Admin. Module Registry for future expansion; Audit Logs. |
| **2. Targeted Notice Board** | Central department notice board for Staff, Registrar, Head, and Teachers. Strict audience targeting (Role, BSc/MSc/PhD, Batch, Section, Course) so unconcerned groups are never spammed. Urgent pinning, attachments, scheduled publish/expiry. |
| **3. Marks Entry & Explicit Publish** | Marks entry via grid or CSV in a hidden `Draft` state. Students are notified **only when the teacher clicks Publish**. Optional **Manual Registrar Mode** routes a notice draft to the Registrar to post on the board. Post-publish edits require a logged reason and re-notify students. |
| **4. Result System Integration + AI Agent** | Integrates with the existing result system via PDF/CSV import. **AI Result Extraction Agent** parses Student IDs, courses, and grades (with OCR if scanned) and produces a validation report. Published **only on the Exam Controller's order**. Results + downloadable marksheets appear **privately** on each student's profile, while teachers receive course-wise grade notifications for the courses they taught. |
| **5. Smart Classroom (Beyond Google Classroom)** | Auto-created from Course Offerings; stream, slides, classwork, rubrics, turn-in board, and auto-sync to Marks. Includes **AI Submission Summary Agent** (turned-in/late/missing + teacher-approved nudges), **Exact-Copy & Text Similarity Detection**, and semester-end auto-archiving to the Knowledge Hub. |
| **6. Teacher Consultation Hours** | Teachers publish weekly consultation schedules; students book individual/group query slots with a topic; automatic reminders and cancellation alerts. |
| **7. Central Knowledge Hub** | PYQs, senior notes, and previous lecture slides linked to `CourseOffering` to provide a **"Who Taught What" timeline**. Teacher Verified badge, contribution points & leaderboard, material request board, OCR + semantic search, **Content Curator Agent**, and **PYQ Analyzer** (topic frequency heatmap). |
| **8. Department Seminar Library** | Dedicated Seminar Library per department. Librarian manages book entries and copy-level counts (total/available/issued), issue/return, and due reminders. Students can request **unavailable books** (hold queue) or **never-purchased books** (with upvotes), automatically notifying the Librarian. |
| **9. Alumni Network** | Graduate registration with Student ID and certificate; **AI Alumni Verification Agent** (OCR + record check → Admin approval); automatic Student → Alumni conversion preserving history; searchable Alumni Directory and referral board. |
| **10. Campus Copilot (Agentic AI Hub)** | Unified role-aware chat interface routing to specialist agents: **Study Tutor (RAG with slide/page citations)**, **Exam Prep Planner**, **Submission Summary Agent**, **Result Extraction Agent**, **Content Curator**, and **PYQ Analyzer**. All write actions require human approval and obey the logged-in user's permissions. |

### 5.2 Reserved Future Modules (P3 Expansion)
- Central Library integration, Hall Seat Allocation & Online Meal Token System (with ML meal-demand prediction), Campus Bus Tracking, Medical Center, Online Fee Payment, and onboarding other departments (EEE, BBA, etc.).

### 5.3 OOP & OOAD Alignment
- **OOP Principles & Patterns:** Inheritance (`BaseUser` → `Student`, `Teacher`, `Alumni`, `Staff`, `Librarian`, `ExamController`), Encapsulation (`MarksSheet`), **State** (`Draft → Published → Amended`), **Observer** (targeted notifications), **Strategy** (audience targeting & best-N CT grading), **Adapter** (external result PDF/CSV import), **Factory** (Knowledge Hub resources), **Command** (approvable AI actions), and **Facade** (`CampusCopilot`).
- **OOAD Diagrams Included in Design & Presentation:** Use Case Diagram, Class Diagram, Sequence Diagrams (Result Publishing, Marks Publish), Activity Diagrams (Book Request, Alumni Verification), State Machine Diagram (Marks Lifecycle), Component & Deployment Diagrams, and ER Diagram.

---

## 6. Agile Methodology

We adopt **Agile Software Development** rather than a rigid Waterfall model because CampusOS combines multiple user roles, institutional workflows, and experimental Agentic AI features that benefit from frequent feedback and iterative refinement.

### Why Agile Fits CampusOS
1. **Continuous Supervisor Feedback:** Every 2 weeks we deliver a working module (e.g., Notice Board, Smart Classroom, Result Integration) that our supervisor can test and critique early.
2. **De-risking AI Components Early:** AI pipelines (OCR, PDF result extraction, RAG citations) have technical uncertainty. Building a vertical slice in Sprint 1–2 prevents late-semester surprises.
3. **Clear Scope Control (MoSCoW):** Features are prioritized into **Must-Have (P1)**, **Should-Have (P2)**, and **Could-Have (P3)** so the core system is always shippable even if stretch goals shift.
4. **Parallel 3-Person Collaboration:** Frontend (Next.js), Backend (Django), and AI (FastAPI/LangGraph) evolve concurrently using shared API contracts and GitHub Pull Requests.

### Agile Engineering Practices
- **User Stories:** Every backlog item follows *"As a [Role], I want [Action], so that [Benefit]"* with clear acceptance criteria.
- **Version Control & Code Review:** GitHub branching (`main` ← `dev` ← `feature/<name>`); every PR requires at least one teammate's review.
- **Kanban / Scrum Board:** Managed via GitHub Projects (`Backlog → To Do → In Progress → Review → Done`).
- **Definition of Done (DoD):** Code passes unit/API tests, meets acceptance criteria, obeys role permissions, is merged via reviewed PR, and is demonstrated in the Sprint Review.

---

## 7. Scrum Framework & Sprint Plan

We execute Agile using the **Scrum Framework** across **7 two-week Sprints (14 weeks total)**.

### 7.1 Scrum Roles (3-Member Team)
| Scrum Role | Assignment | Responsibilities |
|---|---|---|
| **Product Owner (Proxy)** | Member B + **Supervisor** as Stakeholder | Maintains & prioritizes the Product Backlog, clarifies department workflows, accepts sprint increments |
| **Scrum Master** | Member C *(rotates every 2 sprints)* | Facilitates stand-ups & retrospectives, tracks sprint velocity, removes blockers |
| **Development Team** | **Member A** (Frontend & UX)<br>**Member B** (Backend & DB)<br>**Member C** (AI & OOAD) | Self-organizing cross-functional team; each member leads one layer and owns one full-stack feature end-to-end |

### 7.2 Scrum Artifacts & Ceremonies
- **Product Backlog:** Prioritized list of P1/P2 user stories derived from the approved CampusOS Feature List.
- **Sprint Backlog:** Subset of user stories committed for the current 2-week sprint, broken into engineering tasks.
- **Sprint Planning (Day 1 of Sprint, 60 min):** Select sprint goal, estimate effort (story points: 1, 2, 3, 5, 8), assign tasks.
- **Stand-up Syncs (Twice weekly, 15 min):** What I finished, what I'm doing next, any blockers.
- **Sprint Review / Demo (Last day of Sprint, 30 min):** Live demo of working software to teammates (and supervisor at key milestones).
- **Sprint Retrospective (Last day of Sprint, 20 min):** What went well, what slowed us down, one concrete improvement for the next sprint.

### 7.3 Seven-Sprint Scrum Schedule (14 Weeks)

| Sprint | Duration | Sprint Goal | Key User Stories / Backlog Items | Deliverable / Milestone |
|---|---|---|---|---|
| **Sprint 1** | Weeks 1–2 | Foundation, OOAD Design & Auth | • Finalize OOAD diagrams (Use Case, Class, ERD, Sequence)<br>• Set up repo, PostgreSQL+pgvector, Django OOP User/Role models & JWT<br>• Next.js layout, login/register UI, FastAPI+LangGraph PoC | **Approved Proposal & Working Auth** |
| **Sprint 2** | Weeks 3–4 | Core Portal, Targeted Notices & Consultations | • Department/Program/Batch/Course/Offering APIs<br>• Targeted Notice Board (Role/BSc/MSc/Batch/Course filtering)<br>• Teacher Consultation Hours & Student Booking<br>• PDF/PPT OCR & pgvector ingestion pipeline | **Core Portal & Notices Live** |
| **Sprint 3** | Weeks 5–6 | Smart Classroom & Marks Publish Workflow | • Auto-created Classrooms, Stream, Classwork & Submissions<br>• Marks Entry (Draft → Explicit Publish → Notify + Manual Registrar Queue)<br>• **AI Submission Summary Agent** + **Exact-Copy / Similarity Detection** | **Classroom & Marks Publish Demo** |
| **Sprint 4** | Weeks 7–8 | Knowledge Hub, Seminar Library & AI Tutor | • Knowledge Hub (PYQs, Senior Notes, Slides, "Who Taught What", Teacher Verified, Points)<br>• Department Seminar Library (Inventory, Issue/Return, Unavailable/Never-Purchased Book Requests + Upvotes)<br>• **Content Curator Agent** + **Study Tutor RAG (with citations)** | **Mid-Term Demo (Core System Complete)** |
| **Sprint 5** | Weeks 9–10 | Existing Result System Integration | • External Result PDF/CSV Adapter<br>• **AI Result Extraction Agent** (OCR + table parsing + validation report)<br>• Exam Controller Approval & Publish Order<br>• Private Student Result + Marksheet PDF; Teacher Course Grade Alerts | **Result Integration Demo** |
| **Sprint 6** | Weeks 11–12 | Alumni, Campus Copilot & Modularity | • Alumni Registration, Student → Alumni Conversion, Directory & **AI Verification Agent**<br>• **Campus Copilot Orchestrator** + **PYQ Analyzer Heatmap** + **Exam Prep Planner**<br>• QR Attendance, Audit Logs & "Coming Soon" Module Registry Tiles | **Feature Freeze** |
| **Sprint 7** | Weeks 13–14 | Testing, Deployment & Presentation Package | • End-to-end integration tests, RBAC security check, AI accuracy evaluation<br>• Cloud deployment (Vercel + Render + Supabase/Neon)<br>• Guided Feature Tour, **3–5 min Recorded Demo Video**, Slides & Final Report | **Final Defense & Live Showcase** |

### 7.4 Sample User Stories (Sprint Backlog Format)
- **US-01 (Targeted Notice):** *As a Department Staff member, I want to post a notice targeted strictly to BSc 3rd-year students, so that teachers and MSc students are not unnecessarily notified.*
- **US-02 (Marks Publish):** *As a Teacher, I want entered CT marks to stay in Draft until I click Publish (with an option to notify the Registrar), so students never see incomplete marks.*
- **US-03 (Result Integration):** *As the Exam Controller, I want an AI agent to extract student grades from the result PDF for my review and publish them privately to each student's profile while alerting each course teacher.*
- **US-04 (Classroom Integrity):** *As a Teacher, I want an AI agent to summarize how many students turned in an assignment and flag any exact-copy submissions, so I can follow up quickly.*
- **US-05 (Seminar Library):** *As a Student, I want to request a book that the Seminar Library has never purchased and let classmates upvote it, so the Librarian knows which books to buy.*

---

## 8. Expected Outcome & Deliverables

By the end of Sprint 7, the team will deliver:
1. A **live, deployed CampusOS web application** tailored for the CSE department with role-based portals and permission-aware Agentic AI.
2. Complete **OOP source code** (`E:\CampusOS`) demonstrating clean design patterns and modular extensibility.
3. Full **OOAD documentation** (Use Case, Class, Sequence, Activity, State, Component, Deployment, and ER diagrams).
4. A **Final Project Presentation** featuring architecture visuals, a **3–5 minute demo video**, an interactive in-app feature tour, and a live QR link for examiners to test CampusOS directly.
