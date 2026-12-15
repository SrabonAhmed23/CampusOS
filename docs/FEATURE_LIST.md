# CampusOS: Master Feature List
*A central, AI-driven campus operating system, built first for the CSE department*

**Purpose of this document:** a feature list for **supervisor approval**. The approved features then go into the Project Proposal (with OOAD diagrams), the build, and the final presentation.

### Legend
| Tag | Meaning |
|---|---|
| 🤖 | **Agentic AI**: plans multi-step tasks, uses system tools, acts with human approval |
| 💬 | **Generative AI / NLP** (LLM: summarize, draft, translate, chat) |
| 🧠 | **Machine Learning** (prediction, recommendation, similarity, anomaly detection) |
| 👁️ | **Computer Vision** (OCR, barcode, image/face recognition) |
| ⚙️ | **Workflow automation** (rules, triggers, notifications) |
| 🔗 | **Integration** with external systems/APIs |
| 📊 | **Analytics / visualization** |
| 🔒 | **Security / privacy** |
| 🎮 | **Gamification** |

| Priority | Meaning |
|---|---|
| **P1** | Proposed core scope for this 3rd-year project |
| **P2** | Stretch goals: build if time allows |
| **P3** | Future scope, listed in the proposal to show the system can expand |

> [!NOTE]
> **310 features in total, across 24 modules.** About **109 are P1**, and many of those are small sub-features of one screen. The supervisor can move items between P1, P2 and P3.

---

## ⭐ What sets CampusOS apart from Google Classroom

| # | Google Classroom | CampusOS |
|---|---|---|
| 1 | Each class is isolated, and everything is lost after the semester | **Institutional memory**: slides, PYQs, and notes are archived by *course → semester → teacher* and passed down to every future batch |
| 2 | Manual join codes | Classrooms are **auto-created from the department's course offerings and enrollment**, with no joining needed |
| 3 | Doesn't know your routine, attendance, or results | Knows **routine, attendance, marks, results, and library**, so the AI can connect them (e.g. a "missed class catch-up pack") |
| 4 | Plagiarism check only inside one class | **Cross-semester plagiarism detection** against previous batches' submissions |
| 5 | Generic AI | **AI grounded in your own teachers' slides and past papers**, with citations, and mock exams in the style of that teacher's past papers |
| 6 | No institutional workflows | **Marks publish workflow, Exam Controller result publishing, Registrar notices, Seminar Library, consultation hours** |
| 7 | No result system | **Integrates with the existing result system**: an AI agent extracts result PDFs and delivers each result privately |
| 8 | No audience-targeted notice board | Notice board targeted by **role, program (BSc/MSc/PhD), batch, section, course** |
| 9 | Students only | **Full lifecycle**: Student → Alumni (mentoring, referrals, knowledge sharing) |
| 10 | No accreditation support | **OBE CO–PO attainment** computed automatically from marks (useful for BAETE accreditation) |
| 11 | No cross-course awareness | **Deadline clash detector**: warns when one section has too many deadlines in the same week |
| 12 | Single-purpose | **Modular campus OS**: Library, Hall, Transport, and Medical modules plug in later |

---

## Key workflows (from your requirements)

### A. Marks entry → Publish → Notify
```mermaid
stateDiagram-v2
    [*] --> Draft : Teacher enters marks
    Draft --> Draft : Edit / CSV upload / AI anomaly check
    Draft --> Published : Teacher clicks PUBLISH
    Published --> Notified : System notifies enrolled students
    Notified --> RegistrarQueue : Manual mode ON
    RegistrarQueue --> NoticeBoard : Registrar posts notice
    Published --> Amended : Correction with reason
    Amended --> Notified : Students re-notified
    Notified --> [*]
```
Students **cannot see marks while they are in Draft**. Entering marks does nothing on its own; the teacher must **publish** them.

### B. Result integration (existing result system → CampusOS)
```mermaid
sequenceDiagram
    participant RS as External Result System
    participant AG as Result Extraction Agent
    participant EC as Exam Controller
    participant CO as CampusOS
    participant ST as Students
    participant TE as Teachers
    RS->>AG: Result PDF / CSV export
    AG->>AG: Parse tables (OCR if scanned), map Student IDs & courses
    AG->>AG: Validate vs enrollments, recompute GPA
    AG->>EC: Draft + validation report (mismatches highlighted)
    EC->>CO: Approve & order "Publish" (now or scheduled)
    CO->>ST: Private result + marksheet on own profile + notification
    CO->>TE: "Results out": your courses + grades of each student
```

### C. Notice targeting
```mermaid
flowchart LR
    A["Staff / Registrar / Head / Teacher writes notice"] --> B["Choose audience: Role, Program BSc/MSc/PhD, Batch, Section, Course"]
    B --> C{"AI audience check"}
    C --> D["Approval (if required)"]
    D --> E["Published on Notice Board"]
    E --> F["Only matching users notified"]
```

### D. Seminar Library book request
```mermaid
flowchart LR
    S["Student searches book"] --> Q{"Available?"}
    Q -- Yes --> I["Reserve / Issue"]
    Q -- "Issued out" --> H["Join hold queue → notified on return"]
    Q -- "Never purchased" --> P["Purchase request (others can upvote)"]
    P --> L["Librarian notified"]
    L --> AG["Purchase-List Agent compiles requests + syllabus gaps → proposal to Head"]
```

---

## 1. Platform Core & Identity
*Actors: All users, Admin*

| # | Feature | Type | Pri |
|---|---|---|---|
| 1 | Single login for all roles: Student, Teacher, Staff, Alumni, Librarian, Exam Controller, Registrar, Head, Admin | 🔒 | P1 |
| 2 | Role + attribute-based access (department, program BSc/MSc/PhD, batch, section, course) | 🔒 | P1 |
| 3 | Multi-department ready (each department is a separate unit) | | P1 |
| 4 | Module registry: enable/disable modules (Library, Hall, Transport…) per department | ⚙️ | P1 |
| 5 | Unified profile with lifecycle Student → Alumni (history preserved) | | P1 |
| 6 | Bulk user import from CSV/Excel (batch onboarding) | | P1 |
| 7 | Email/phone OTP verification | 🔒 | P1 |
| 8 | Two-factor authentication for staff & Exam Controller | 🔒 | P2 |
| 9 | Personalized role dashboard ("Today": classes, deadlines, notices) | | P1 |
| 10 | Global semantic search (people, courses, notices, notes, books) | 💬 | P2 |
| 11 | Ctrl+K command palette for quick navigation | | P2 |
| 12 | Bangla / English bilingual interface | | P2 |
| 13 | Dark/light theme, responsive on all devices | | P1 |
| 14 | Installable web app (PWA) with push notifications | | P2 |
| 15 | Personal activity timeline | | P2 |
| 16 | Temporary delegation of approval rights (e.g. Head on leave) | ⚙️ | P2 |
| 17 | Audit log of critical actions (marks changed, result published, notice posted) | 🔒 | P1 |
| 18 | Student ID card OCR during signup to auto-fill ID, name, batch | 👁️ | P2 |
| 19 | Profile photo check against the ID card photo | 👁️ | P3 |
| 20 | Digital student ID card with QR | | P2 |

## 2. Notice Board & Communication
*Actors: Staff, Registrar, Head, Teacher, Student, Alumni*

| # | Feature | Type | Pri |
|---|---|---|---|
| 21 | Central digital notice board per department | | P1 |
| 22 | Staff, Registrar, Head, and Teachers can post (permission-based) | 🔒 | P1 |
| 23 | Audience targeting: role, program (BSc/MSc/PhD), batch, semester, section, course, individual | | P1 |
| 24 | Only targeted users are notified (a student-only notice doesn't notify teachers) | ⚙️ | P1 |
| 25 | Categories: Academic, Exam, Result, Event, Holiday, Scholarship, Urgent | | P1 |
| 26 | Urgent notices pinned + sent via push/email | ⚙️ | P1 |
| 27 | Scheduled publishing & auto-expiry | ⚙️ | P1 |
| 28 | Attachments (PDF/images) with in-app preview | | P1 |
| 29 | Read receipts & "seen by X%" analytics | 📊 | P2 |
| 30 | "Acknowledge required" notices | | P2 |
| 31 | Approval workflow: Staff draft → Head/Registrar approves → publish | ⚙️ | P2 |
| 32 | AI notice drafter: rough instruction → formal notice in Bangla & English | 💬 | P2 |
| 33 | AI audience detector: reads the notice and suggests the correct audience | 🤖 | P2 |
| 34 | Paper notice → photo → OCR → searchable digital notice | 👁️ | P2 |
| 35 | Personal AI daily/weekly digest of relevant notices | 💬 | P2 |
| 36 | On-demand notice translation | 💬 | P2 |
| 37 | "Ask the notice board" chat ("Last date of form fill-up?") | 🤖 | P2 |
| 38 | Conflict detector: warns if a new notice clashes with existing dates/events | 🤖 | P3 |
| 39 | Digital signage mode for a corridor TV | | P2 |
| 40 | Notification center with per-category channel preferences | | P1 |
| 41 | Course announcements (teacher → enrolled students) | | P1 |
| 42 | Direct messaging student ↔ teacher (respects consultation hours) | | P2 |
| 43 | Batch/section group channels moderated by the CR (Class Representative) | | P2 |
| 44 | CR broadcast within own section | | P2 |
| 45 | Emergency broadcast to all users on all channels | | P2 |

## 3. Marks Entry & Publish Workflow
*Actors: Teacher, Student, Registrar, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 46 | Marks entry per assessment: CT, quiz, assignment, attendance, mid, lab, viva | | P1 |
| 47 | Entry via editable grid or CSV/Excel upload | | P1 |
| 48 | **Draft state**: entered marks are hidden from students | | P1 |
| 49 | **Explicit Publish** action per assessment (with confirmation) | ⚙️ | P1 |
| 50 | On publish, every enrolled student of that course/section is notified | ⚙️ | P1 |
| 51 | Students see only their own marks (optional class average/highest) | 🔒 | P1 |
| 52 | **Manual mode**: on publish, a notice draft is auto-sent to the Registrar/Office to post on the notice board | ⚙️ | P1 |
| 53 | Post-publish edits need a reason; students re-notified; full version history | 🔒 | P1 |
| 54 | Configurable rules (e.g. best 3 of 4 CTs) | | P1 |
| 55 | Auto total & grade calculation per university grading policy | | P1 |
| 56 | Validation: out-of-range marks, missing students, duplicate rows | | P1 |
| 57 | Photo of handwritten mark sheet → OCR table → teacher verifies | 👁️ | P2 |
| 58 | Student recheck request with tracking | ⚙️ | P2 |
| 59 | AI anomaly detection before publish (e.g. 9 typed instead of 90, unusual shifts) | 🧠 | P2 |
| 60 | Marks distribution histogram & CO attainment for the teacher | 📊 | P2 |
| 61 | AI short personalized feedback per student from marks pattern | 💬 | P3 |
| 62 | Marks entry deadline windows set by the exam committee | ⚙️ | P2 |

## 4. Result Integration (with the existing result system)
*Actors: Exam Controller, Student, Teacher, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 63 | Integration adapter for the existing result system (PDF / CSV / API import), no rebuild | 🔗 | P1 |
| 64 | Exam Controller dashboard: review imported results | | P1 |
| 65 | Results publish **only on the Exam Controller's order** (now or scheduled) | ⚙️ | P1 |
| 66 | Result shown **privately on each student's own profile**, with no public result list | 🔒 | P1 |
| 67 | Each student notified on publish | ⚙️ | P1 |
| 68 | Teachers who taught that semester get notified with their course(s) and each student's grades | ⚙️ | P1 |
| 69 | Course-wise grade sheet for the respective teacher; Head sees all | 🔒 | P1 |
| 70 | Digital marksheet (PDF) published with the result, downloadable from the profile | | P1 |
| 71 | **🤖 Result Extraction Agent**: reads result PDFs (OCR if scanned), parses Student ID/course/grade/GPA, maps them to students, prepares a draft for approval | 🤖👁️ | P1 |
| 72 | Validation report: unknown IDs, missing courses, GPA mismatches flagged before publish | 🤖 | P1 |
| 73 | GPA/CGPA recomputation to cross-check the external system | | P1 |
| 74 | QR-verifiable marksheet (employers scan to verify) | 🔒 | P2 |
| 75 | Tamper-proof digital signature/hash of published results | 🔒 | P2 |
| 76 | Department result analytics: pass rate, grade distribution, course difficulty | 📊 | P2 |
| 77 | Student GPA trend graph across semesters | 📊 | P1 |
| 78 | Re-publication with change log for corrections | | P2 |
| 79 | CGPA target calculator ("What GPA do I need next semester?") | 🧠 | P2 |
| 80 | Retake/improvement eligibility auto-detected & notified | ⚙️ | P2 |
| 81 | Result explanation chat ("Why is my CGPA 3.42?") | 💬 | P3 |

## 5. Smart Classroom (Google Classroom features + more)
*Actors: Teacher, Student, TA/Lab Instructor*

| # | Feature | Type | Pri |
|---|---|---|---|
| 82 | Classroom **auto-created for every course offering**, students auto-enrolled | ⚙️ | P1 |
| 83 | Stream with announcements & comments | | P1 |
| 84 | Upload slides, notes, videos, links | | P1 |
| 85 | Week/topic organization aligned with the course outline | | P1 |
| 86 | Classwork: assignments, quizzes, questions, materials | | P1 |
| 87 | Due dates, late policy, auto-reminders before deadline | ⚙️ | P1 |
| 88 | Calendar export (Google/Outlook iCal) | 🔗 | P2 |
| 89 | Rich text, code blocks, LaTeX math in posts | | P1 |
| 90 | **Auto-archive slides to the Knowledge Hub after the semester** | ⚙️ | P1 |
| 91 | Course outline with CO–PO mapping attached | | P2 |
| 92 | Co-teacher, lab instructor, and TA roles | | P2 |
| 93 | Temporary guest-lecturer access | | P3 |
| 94 | Live class link scheduling (Meet/Zoom/Jitsi) | 🔗 | P2 |
| 95 | Lecture recording → auto transcript, chapters, summary | 💬 | P2 |
| 96 | Slides → AI study pack (summary, key terms, MCQs) | 💬 | P2 |
| 97 | Topic-wise doubt board (anonymous option) | | P2 |
| 98 | AI merges duplicate doubts | 💬 | P3 |
| 99 | Live polls / "I'm confused" meter during lecture | | P2 |
| 100 | Material engagement analytics (who viewed what) | 📊 | P2 |
| 101 | **🤖 Missed-class catch-up pack**: uses attendance + that day's materials to build a summary for absent students | 🤖 | P2 |

## 6. Assignments, Submissions & Academic Integrity
*Actors: Teacher, Student*

| # | Feature | Type | Pri |
|---|---|---|---|
| 102 | Submit files/text/code/links; resubmit before the deadline | | P1 |
| 103 | Turn-in board: turned in / late / missing / graded | | P1 |
| 104 | **🤖 Submission Summary Agent**: "42/60 turned in, 8 late, 10 missing". Lists names and offers to nudge missing students (teacher approves) | 🤖 | P1 |
| 105 | **Exact-copy detection** (identical files between students) | 🧠 | P1 |
| 106 | Near-duplicate text similarity across the class | 🧠 | P1 |
| 107 | Code plagiarism detection (token/AST based, MOSS-style) | 🧠 | P2 |
| 108 | **Cross-semester plagiarism** against previous batches' archived submissions | 🧠 | P2 |
| 109 | Side-by-side similarity report with highlights | | P2 |
| 110 | AI-written-content likelihood indicator (advisory only) | 🧠 | P3 |
| 111 | Rubric builder & rubric-based grading | | P1 |
| 112 | **🤖 AI Grading Assistant**: pre-grades with the rubric, drafts feedback; teacher finalizes | 🤖 | P2 |
| 113 | Auto-judge for programming assignments (test cases) | 🔗 | P2 |
| 114 | In-app scanner: handwritten pages → clean PDF (deskew/enhance) | 👁️ | P2 |
| 115 | Group assignments with contribution tracking & peer rating | | P2 |
| 116 | Anonymous peer review | | P3 |
| 117 | Extension request workflow | ⚙️ | P2 |
| 118 | Inline PDF annotation when returning work | | P2 |
| 119 | Classwork grades flow into the Marks module (publish rules apply) | ⚙️ | P1 |
| 120 | AI-suggested viva questions from a suspicious submission's own content | 🤖 | P3 |
| 121 | **Deadline clash detector**: warns teachers when a section already has many deadlines that week | 🧠 | P2 |

## 7. Teacher Consultation Hours
*Actors: Teacher, Student*

| # | Feature | Type | Pri |
|---|---|---|---|
| 122 | Teachers publish weekly consultation hours | | P1 |
| 123 | Students book slots (individual/group) with a topic | | P1 |
| 124 | Reminders & cancellation notifications | ⚙️ | P1 |
| 125 | Slots auto-blocked around the teacher's class routine | ⚙️ | P2 |
| 126 | Live status: In office / In class / On leave | | P2 |
| 127 | Virtual queue token for walk-in hours | | P2 |
| 128 | Online consultation via video link | 🔗 | P2 |
| 129 | **🤖 Pre-consultation brief**: summarizes the student's question, related materials, recent performance | 🤖 | P3 |
| 130 | Auto-built FAQ from frequent consultation topics | 💬 | P3 |

## 8. Central Knowledge Hub
*Actors: Student, Teacher, Alumni*

| # | Feature | Type | Pri |
|---|---|---|---|
| 131 | Previous Year Questions by course / year / exam type | | P1 |
| 132 | Senior notes uploads | | P1 |
| 133 | Previous lecture slides archive by offering | | P1 |
| 134 | **Course history timeline**: which teacher taught it in which semester, with their materials | | P1 |
| 135 | Teacher Verified badge | | P1 |
| 136 | Upvotes, ratings, comments | | P1 |
| 137 | Contribution points & leaderboard | 🎮 | P1 |
| 138 | Request board for missing materials | | P1 |
| 139 | **🤖 Content Curator Agent**: auto-tags course/topic/year, detects duplicates, scores quality, routes to teacher for verification | 🤖 | P1 |
| 140 | OCR for scanned PYQs → searchable text | 👁️ | P1 |
| 141 | **🤖 PYQ Analyzer**: splits papers into questions, tags topics, shows topic frequency heatmap & repeated questions | 🤖 | P1 |
| 142 | Semantic search inside PDFs (finds the exact page) | 💬 | P1 |
| 143 | Visibility controls: teacher-only / department-only / public | 🔒 | P1 |
| 144 | Version history of materials | | P2 |
| 145 | Crowdsourced PYQ solutions with teacher verification | | P2 |
| 146 | AI model answers (clearly labeled "AI-generated, unverified") | 💬 | P2 |
| 147 | Handwritten notes enhancement → clean PDF | 👁️ | P2 |
| 148 | Offline download packs per course | | P2 |
| 149 | Course "survival guide" by seniors, AI-summarized | 💬 | P2 |
| 150 | Material recommendations based on what you're studying | 🧠 | P2 |
| 151 | Course topic knowledge graph (prerequisite links) | 🧠 | P3 |

## 9. AI Learning & Tutor
*Actors: Student*

| # | Feature | Type | Pri |
|---|---|---|---|
| 152 | **🤖 Course-grounded AI Tutor** with citations to slides/pages | 🤖 | P1 |
| 153 | Quiz & flashcard generation from course material | 💬 | P1 |
| 154 | **🤖 Exam Prep Planner**: exam date + PYQ trends + weak topics → daily plan + reminders | 🤖 | P1 |
| 155 | Spaced-repetition review scheduler | 🧠 | P2 |
| 156 | Weak-topic tracking (knowledge tracing) | 🧠 | P2 |
| 157 | Socratic mode: hints, not answers | 💬 | P2 |
| 158 | **🤖 Code Mentor**: runs code in a sandbox, explains errors & complexity | 🤖 | P2 |
| 159 | Photo of a problem/diagram → explanation from course material | 👁️💬 | P2 |
| 160 | Bangla explanation mode | 💬 | P2 |
| 161 | **Mock exams in the style of a specific teacher's past papers** | 🤖 | P2 |
| 162 | Syllabus-mapped video recommendations (YouTube/NPTEL) | 🔗 | P2 |
| 163 | Personal learning analytics dashboard | 📊 | P2 |
| 164 | Voice tutor (speech in/out) | 💬 | P3 |
| 165 | Study-group matcher (shared weak topics & free time) | 🧠 | P3 |
| 166 | Focus timer & study streaks | 🎮 | P3 |

## 10. Attendance
*Actors: Teacher, Student, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 167 | Rotating dynamic QR attendance (screenshots of the code stop working) | 🔒 | P1 |
| 168 | Teacher manual attendance grid | | P1 |
| 169 | Live attendance % with warnings below the threshold (e.g. 75%) | ⚙️ | P1 |
| 170 | Geofence / campus Wi-Fi check | | P2 |
| 171 | Proxy detection: ML flags one device marking for many students | 🧠 | P2 |
| 172 | Exam eligibility (collegiate / non-collegiate) auto-computed | ⚙️ | P2 |
| 173 | Leave/medical application with document & approval | ⚙️ | P2 |
| 174 | Attendance analytics per course | 📊 | P2 |
| 175 | Classroom photo → face-recognition attendance (opt-in, privacy-aware) | 👁️ | P3 |
| 176 | Optional guardian notifications | | P3 |

## 11. Routine, Scheduling & Exams
*Actors: Head, Coordinator, Teacher, Student*

| # | Feature | Type | Pri |
|---|---|---|---|
| 177 | Personal class routine view | | P1 |
| 178 | Class cancel/reschedule with auto-notification | ⚙️ | P1 |
| 179 | Exam schedule publishing | | P1 |
| 180 | Academic calendar | | P1 |
| 181 | **🤖 Routine Generator**: constraint solver + natural-language rules ("No 4th-year classes Thursday after 2pm") | 🤖 | P2 |
| 182 | **🤖 Makeup class finder**: common free slot for section + room | 🤖 | P2 |
| 183 | Free room/lab finder | | P2 |
| 184 | Exam seat plan generator (printable) | ⚙️ | P2 |
| 185 | Fair invigilation duty roster | 🧠 | P2 |
| 186 | Exam clash detector for retake students | ⚙️ | P2 |
| 187 | Teacher workload dashboard | 📊 | P2 |

## 12. Academic Advising & Student Success
*Actors: Advisor, Student, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 188 | Assigned academic advisor per student | | P1 |
| 189 | Course registration with prerequisite checks | ⚙️ | P2 |
| 190 | **🤖 Academic Advisor Agent**: credit-load planning, what-if CGPA | 🤖 | P2 |
| 191 | **Early-warning risk prediction** (attendance + CT + submission behavior) → advisor alert | 🧠 | P2 |
| 192 | Advisor intervention log | | P2 |
| 193 | Graduation audit: remaining credits/courses | ⚙️ | P2 |
| 194 | Student achievement portfolio (awards, contests, projects) | | P2 |
| 195 | Scholarship/waiver eligibility checker | ⚙️ | P3 |

## 13. Alumni Network
*Actors: Alumni, Student, Admin*

| # | Feature | Type | Pri |
|---|---|---|---|
| 196 | Alumni registration (Student ID, batch, passing year, certificate) | | P1 |
| 197 | **🤖 Alumni Verification Agent**: OCR certificate, cross-checks records, confidence score → admin | 🤖👁️ | P1 |
| 198 | Automatic Student → Alumni conversion on graduation | ⚙️ | P1 |
| 199 | Alumni directory (filter by company, country, batch, skill) | | P1 |
| 200 | Alumni profile: company, role, location | | P1 |
| 201 | Job/internship referral board | | P1 |
| 202 | Alumni contributions to the Knowledge Hub | | P1 |
| 203 | **🤖 Mentor Matchmaking Agent**: matches students ↔ alumni, drafts intros, proposes slots | 🤖 | P2 |
| 204 | Alumni events & reunions | | P2 |
| 205 | Alumni talk / AMA sessions | | P2 |
| 206 | World map of alumni | 📊 | P2 |
| 207 | Company-wise interview experience repository | | P2 |
| 208 | Alumni giving / scholarship pledges | | P3 |
| 209 | AI-generated alumni newsletter from department news | 💬 | P3 |
| 210 | Import profile from LinkedIn PDF export | 🔗 | P3 |

## 14. Career & Skills
*Actors: Student, Alumni, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 211 | Competitive programming tracker (Codeforces/AtCoder/LeetCode) | 🔗 | P2 |
| 212 | Department CP leaderboard & contest calendar | 🎮 | P2 |
| 213 | GitHub project showcase | 🔗 | P2 |
| 214 | Auto-filled resume builder | | P2 |
| 215 | **🤖 Resume vs job description analyzer** | 🤖 | P2 |
| 216 | Skill-gap learning roadmap | 🧠 | P2 |
| 217 | Job board with eligibility filters | | P2 |
| 218 | Internship tracking & report submission | | P2 |
| 219 | Placement statistics | 📊 | P2 |
| 220 | **🤖 AI mock interview** (technical + behavioral, voice) | 🤖 | P3 |
| 221 | Recruitment drive management | | P3 |

## 15. Projects & Thesis
*Actors: Student, Supervisor, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 222 | Searchable archive of past projects/theses | | P1 |
| 223 | Group formation | | P2 |
| 224 | Supervisor matching by research interest | 🧠 | P2 |
| 225 | Proposal submission & approval workflow | ⚙️ | P2 |
| 226 | Weekly progress logs | | P2 |
| 227 | **🤖 Topic novelty check** vs archive & arXiv | 🤖 | P2 |
| 228 | Public project showcase gallery | | P2 |
| 229 | **🤖 Literature search agent** | 🤖 | P3 |
| 230 | Defense scheduling & evaluation rubric | | P3 |

## 16. Seminar Library (one per department)
*Actors: Librarian, Student, Teacher, Head*

| # | Feature | Type | Pri |
|---|---|---|---|
| 231 | Each department has its own Seminar Library section | | P1 |
| 232 | Librarian book entry: title, author, edition, ISBN, copies, shelf | | P1 |
| 233 | Copy-level tracking (accession number / QR per physical copy) | | P1 |
| 234 | Live counts: total / available / issued | | P1 |
| 235 | Catalog search & browse | | P1 |
| 236 | Issue & return with due dates | | P1 |
| 237 | Due reminders, overdue tracking, fines | ⚙️ | P1 |
| 238 | Request an issued-out book → notified when returned | ⚙️ | P1 |
| 239 | **Request a never-purchased book**; other students upvote to show demand; librarian notified | ⚙️ | P1 |
| 240 | Course reading lists: syllabus books marked available/unavailable | | P1 |
| 241 | Reservation/hold queue | | P2 |
| 242 | Phone camera ISBN barcode scan to add/issue books | 👁️ | P2 |
| 243 | Book cover photo → auto-fill details (OCR + Open Library API) | 👁️🔗 | P2 |
| 244 | **Demand forecasting**: which books to buy before the semester (enrollment + requests) | 🧠 | P2 |
| 245 | **🤖 Purchase-List Agent**: combines requests + missing syllabus books → drafts purchase proposal for the Head | 🤖 | P2 |
| 246 | Book recommendations by course/topic | 🧠 | P2 |
| 247 | Digital shelf (e-books, theses) | | P2 |
| 248 | Library dashboard: most issued, idle books | 📊 | P2 |
| 249 | Lost/damaged book reports | | P2 |
| 250 | Future integration with the Central Library | 🔗 | P3 |

## 17. Events & Clubs
*Actors: Club admin, Student, Teacher*

| # | Feature | Type | Pri |
|---|---|---|---|
| 251 | Event creation & registration with QR tickets | | P2 |
| 252 | QR check-in | | P2 |
| 253 | Club pages & membership | | P2 |
| 254 | Auto-generated certificates with verification QR | ⚙️ | P2 |
| 255 | Contest/hackathon management | | P3 |
| 256 | Event photo gallery with opt-in face tagging | 👁️ | P3 |
| 257 | AI poster & caption generator | 💬 | P3 |
| 258 | Feedback forms with sentiment analysis | 🧠 | P3 |

## 18. Labs & Resources
*Actors: Lab staff, Teacher, Student*

| # | Feature | Type | Pri |
|---|---|---|---|
| 259 | Lab/room/projector booking | | P2 |
| 260 | Equipment inventory with QR tags | | P2 |
| 261 | PC fault reporting with photo | | P2 |
| 262 | Lab software request workflow | ⚙️ | P3 |
| 263 | Camera-based lab occupancy count (no identities) | 👁️ | P3 |
| 264 | Predictive maintenance from usage logs | 🧠 | P3 |

## 19. Feedback & Grievance
*Actors: Student, Head, Staff*

| # | Feature | Type | Pri |
|---|---|---|---|
| 265 | Anonymous course & teacher evaluation | 🔒 | P2 |
| 266 | Sentiment & theme analysis of feedback (anonymized summary to Head) | 🧠 | P2 |
| 267 | Complaint box with tracking & response deadline | ⚙️ | P2 |
| 268 | **🤖 Complaint Triage Agent**: classify, prioritize, route, draft reply | 🤖 | P2 |
| 269 | Confidential anti-ragging/harassment reporting | 🔒 | P2 |
| 270 | Suggestion box with voting | | P3 |

## 20. Department Administration, Analytics & Accreditation
*Actors: Head, Coordinator, Staff*

| # | Feature | Type | Pri |
|---|---|---|---|
| 271 | Department KPI dashboard | 📊 | P1 |
| 272 | **🤖 Natural-language analytics**: "Students below 60% attendance in 3rd year" → safe read-only query → chart | 🤖 | P2 |
| 273 | **OBE CO–PO attainment** auto-computed from marks | 📊 | P2 |
| 274 | Faculty profiles & publication tracking (Google Scholar link) | 🔗 | P2 |
| 275 | Certificate/testimonial/NOC generation with approval | ⚙️ | P2 |
| 276 | Student service requests (transcript, certificate) tracking | ⚙️ | P2 |
| 277 | **🤖 Accreditation report drafter** (self-assessment report sections from data) | 🤖 | P3 |
| 278 | **🤖 Meeting assistant**: audio → transcript, summary, action items assigned | 🤖 | P3 |
| 279 | Staff task management | | P3 |
| 280 | Department inventory & budget | | P3 |

## 21. Agentic AI Platform (the central AI layer)
*Actors: All users*

| # | Feature | Type | Pri |
|---|---|---|---|
| 281 | **Campus Copilot**: one chat that routes requests to specialist agents | 🤖 | P1 |
| 282 | Role-aware agents: the same chat has different abilities per role | 🔒 | P1 |
| 283 | Human-in-the-loop approval cards for every write action | 🔒 | P1 |
| 284 | Agent action audit log | 🔒 | P1 |
| 285 | Agent memory (goals, preferences, weak topics) | 🧠 | P2 |
| 286 | Proactive background agents (digests, early warning, reminders) | ⚙️ | P2 |
| 287 | MCP tool server exposing CampusOS functions to agents | 🔗 | P2 |
| 288 | Prompt-injection & data-leak guardrails | 🔒 | P2 |
| 289 | Agent evaluation dashboard (accuracy, cost, usage) | 📊 | P3 |
| 290 | Voice interface for the Copilot | 💬 | P3 |
| 291 | Department admins can enable/disable individual agents | ⚙️ | P3 |

## 22. Security & Privacy
| # | Feature | Type | Pri |
|---|---|---|---|
| 292 | Marks/results visible only to the owner + authorized staff | 🔒 | P1 |
| 293 | Consent management for camera/face features | 🔒 | P2 |
| 294 | Rate limiting & login-attempt protection | 🔒 | P2 |
| 295 | Automated backup & restore | | P2 |
| 296 | Personal data export/delete for alumni | 🔒 | P3 |

## 23. Wellbeing & Accessibility
| # | Feature | Type | Pri |
|---|---|---|---|
| 297 | Screen-reader friendly (WCAG) | | P2 |
| 298 | Text-to-speech for notices and notes | 💬 | P3 |
| 299 | Anonymous wellbeing check-in & counselling booking | | P3 |
| 300 | Lost & found with image matching | 👁️ | P3 |

## 24. Future Campus Modules (reserved space)
| # | Feature | Type | Pri |
|---|---|---|---|
| 301 | Hall seat allocation | | P3 |
| 302 | Online hall meal token booking | | P3 |
| 303 | Meal demand prediction to reduce food waste | 🧠 | P3 |
| 304 | QR/face verification at the dining hall | 👁️ | P3 |
| 305 | Bus GPS tracking & seat booking | 🔗 | P3 |
| 306 | Medical center appointments & e-prescriptions | | P3 |
| 307 | Central library integration | 🔗 | P3 |
| 308 | Fee payment (bKash / Nagad / card) | 🔗 | P3 |
| 309 | Onboarding other departments (EEE, BBA…) | | P3 |
| 310 | Campus map & indoor navigation | | P3 |

---

## Summary by technology
| Tech | Approx. count | Headline examples |
|---|---|---|
| 🤖 Agentic AI | ~35 | Result Extraction, Submission Summary, Content Curator, PYQ Analyzer, Exam Planner, Copilot, Purchase-List, Mentor Matching |
| 💬 GenAI / NLP | ~25 | Notice drafter, lecture summaries, study packs, digests |
| 🧠 Machine Learning | ~25 | Plagiarism similarity, early warning, demand forecasting, anomaly detection |
| 👁️ Computer Vision | ~18 | Result PDF OCR, handwritten marks OCR, ISBN scan, certificate OCR, ID card OCR |

---

## OOP / OOAD plan (for the proposal and presentation)

### OOP concepts & design patterns used in CampusOS
| Concept / Pattern | Where it appears |
|---|---|
| **Inheritance & polymorphism** | Abstract `User` → `Student`, `Teacher`, `Alumni`, `Staff`, `Librarian`, `ExamController` |
| **Encapsulation** | `Marks` can only change state through `publish()` / `amend()`, never by direct field edits |
| **Abstraction (interfaces)** | `Notifiable`, `Publishable`, `Searchable` |
| **State pattern** | Marks: Draft → Published → Amended. Book copy: Available → Issued → Overdue |
| **Observer pattern** | Publishing marks, results, or notices notifies subscribed users |
| **Strategy pattern** | Audience targeting (by role / program / batch / course), grading policies (best-N CT) |
| **Adapter pattern** | `ResultSystemAdapter` wraps the external result system (PDF/CSV/API) |
| **Factory pattern** | `ResourceFactory` creates Slide / Note / PYQ / Lab resources |
| **Command pattern** | Agent actions are commands that can be approved, executed, and logged |
| **Chain of Responsibility** | Notice approval chain: Staff → Registrar → Head |
| **Facade** | `CampusCopilot` gives one interface over many agents |
| **Singleton** | Configuration / module registry |

### Diagrams to include
| Diagram | Proposal | Presentation | Example in CampusOS |
|---|---|---|---|
| **Use Case diagram** | ✅ | ✅ | Actors: Student, Teacher, Alumni, Staff, Registrar, Exam Controller, Librarian, Head, AI Agent |
| **Use case descriptions** (tabular) | ✅ | | Publish Marks, Publish Result, Request Book |
| **Class diagram** | ✅ | ✅ | User hierarchy, Course/Offering, Marks, Notice, Book/Copy |
| **Sequence diagram** | ✅ | ✅ | Result publishing (Workflow B), marks publish |
| **Activity diagram** | ✅ | ✅ | Library book request (Workflow D), alumni registration |
| **State machine diagram** | ✅ | ✅ | Marks lifecycle (Workflow A), book copy states |
| **Component diagram** | ✅ | | Frontend, Core API, AI Service, DB, external result system |
| **Deployment diagram** | ✅ | ✅ | Browser, web server, AI server, database, cloud |
| **ER diagram** | ✅ | ✅ | Database design |
| **Collaboration/Communication** (optional) | | ✅ | Agent ↔ tools interaction |

### Presentation package
- Slide deck with architecture and the diagrams above
- **Recorded demo video** (3–5 minutes, one scenario per role)
- **Clickable UI prototype** (Figma) for the proposal stage
- Live deployed link + QR code on the slides
- **Feature tour** inside the app (guided onboarding)
- Poster / one-page project summary

---

## Next steps
1. **Supervisor reviews this list** and confirms the P1 scope.
2. **Project Proposal**: introduction, problem statement, objectives, scope (approved features), methodology, OOAD diagrams, tech stack, timeline, team roles, expected outcome.
3. **Build** (sprint plan revised to match the approved scope).
4. **Presentation**: diagrams, demo video, live demo.
