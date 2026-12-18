# CampusOS UI & Data Specifications

## 1. Student Personal Profile — Academic Result / Transcript Section
*Reference screenshot saved at:* `E:\CampusOS\docs\references\student_profile_result_reference.jpg`

### Privacy & Visibility
- Visible **only** to the logged-in student on their own Personal Profile (and authorized academic staff/Exam Controller). Never exposed in a public batch-wide sheet.
- Populated automatically after the **Exam Controller** approves and publishes results extracted by the **AI Result Extraction Agent**.

### Layout & Required Fields
1. **Academic Summary Card (Top):**
   - **Student Name** (full name)
   - **Batch** (format: `[BatchCode] Semester Year`, e.g., `[053] Fall 2022`)
   - **Program** (full program title, e.g., `Bachelor of Science in Computer Science & Engineering`)
   - **Total Attempted Credit** (formatted to 2 decimal places, e.g., `126.00`)
   - **Total Earned Credit** (formatted to 2 decimal places, e.g., `126.00`)
   - **GPA** (latest semester GPA, 2 decimal places, e.g., `4.00`)
   - **CGPA** (cumulative GPA, 2 decimal places, e.g., `3.95`)
   - **Download Official Marksheet (PDF)** button.

2. **Clickable Semester List & Semester Detail Popup (Modal / Drawer):**
   - Below the summary card, display each completed/enrolled **Semester** (e.g., `Fall 2022`, `Spring 2023`, `Fall 2023`, ...) showing semester GPA, earned credits, and a badge if any backlog/retake was taken that semester.
   - **Clicking on a semester** opens a **popup modal/drawer** displaying:
     - **Semester Header:** Semester name, Semester GPA, Semester Attempted/Earned Credits, and Backlog/Retake summary.
     - **Course-Wise Result Table** (styled with deep navy header + alternating white/light-blue striped rows, scrollable on mobile):
       1. **Course** (Course Code & Course Title)
       2. **Type** (`Regular` / `Backlog` / `Retake` / `Improvement` badge — for backlogs, also shows the original semester/level if applicable)
       3. **Credit** (e.g., `3.00`)
       4. **Grade** (e.g., `A+`, `A`, `A-`, `B+`, `F`, ...)
       5. **Grade Point** (e.g., `4.00`)
       6. **Course Status** (`Passed` / `Failed` / `Backlog Cleared` / `Retake` / `Incomplete`)
     - **Download Semester Marksheet (PDF)** button inside the popup.

### Backend Fields Required (`StudentResult` / `CourseGrade`)
- `student`: FK to `Student` (`full_name`, `batch_code`, `intake_semester`, `program_name`)
- `semester`: semester identifier (clickable grouping key)
- `total_attempted_credit`: `DecimalField(max_digits=6, decimal_places=2)`
- `total_earned_credit`: `DecimalField(max_digits=6, decimal_places=2)`
- `gpa`: `DecimalField(max_digits=4, decimal_places=2)` (per semester)
- `cgpa`: `DecimalField(max_digits=4, decimal_places=2)` (cumulative up to that semester)
- Per-course rows: `course_code`, `course_title`, `enrollment_type` (`REGULAR` | `BACKLOG` | `RETAKE` | `IMPROVEMENT`), `original_semester` (nullable, for backlogs), `credit`, `grade`, `grade_point`, `course_status` (`PASSED` | `FAILED` | `BACKLOG_CLEARED` | `INCOMPLETE`)

## 2. Official MBSTU CSE Rooms & Labs
- **Classrooms:** `338`, `339`, `340`, `341`
- **Software Labs:** `SOFTWARE-LAB-01`, `SOFTWARE-LAB-02`, `SOFTWARE-LAB-03`
- **Hardware Lab:** `HARDWARE-LAB-01`
