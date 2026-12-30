from django.conf import settings
from django.db import models


class Department(models.Model):
    code = models.CharField(max_length=20, unique=True)  # CSE, ICT
    id_prefix = models.CharField(max_length=10, default="CE")  # CE for CSE, IT for ICT
    name = models.CharField(max_length=150)
    faculty = models.CharField(max_length=100, default="Engineering")
    is_active = models.BooleanField(default=True)

    def __str__(self) -> str:
        return f"{self.code} - {self.name}"


class Program(models.Model):
    class Level(models.TextChoices):
        BSC = "BSC", "Undergraduate (B.Sc. Engg.)"
        MSC = "MSC", "Postgraduate (M.Sc. Engg.)"
        PHD = "PHD", "PhD"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="programs")
    level = models.CharField(max_length=10, choices=Level.choices, default=Level.BSC)
    name = models.CharField(max_length=150)

    def __str__(self) -> str:
        return f"{self.name} ({self.level})"


class AcademicSession(models.Model):
    """e.g. 2023-24 (short_code '24', required_credits 160) vs older 2019-20 (130 credits)."""
    name = models.CharField(max_length=20, unique=True)  # e.g. 2023-24
    short_code = models.CharField(max_length=4)  # e.g. 24 -> CE24029
    required_credits = models.DecimalField(max_digits=6, decimal_places=2, default=160.00)
    current_semester_code = models.CharField(max_length=10, blank=True, default="")
    exam_title = models.CharField(max_length=200, blank=True, default="")
    exam_held_in = models.CharField(max_length=80, blank=True, default="")
    exam_start_date = models.CharField(max_length=30, blank=True, default="")

    class Meta:
        ordering = ["-name"]

    @property
    def batch_number(self) -> int:
        try:
            start_year = int(self.name.split("-")[0])
            return start_year - 2002  # 2023-24 -> 21st Batch
        except Exception:
            return 0

    @property
    def batch_label(self) -> str:
        n = self.batch_number
        if n <= 0:
            return ""
        suffix = "th" if 11 <= (n % 100) <= 13 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
        return f"{n}{suffix} Batch"

    def __str__(self) -> str:
        return f"{self.batch_label} ({self.name})"


class ResidentialHall(models.Model):
    class GenderType(models.TextChoices):
        MALE = "MALE", "Male (Boys)"
        FEMALE = "FEMALE", "Female (Girls)"

    name = models.CharField(max_length=150, unique=True)
    gender = models.CharField(max_length=10, choices=GenderType.choices, default=GenderType.MALE)
    portal_url = models.URLField(blank=True)  # e.g. Shaheed Osman Hadi Hall external link
    is_external_active = models.BooleanField(default=False)
    phone = models.CharField(max_length=40, default="+88-0921-62410")

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return self.name


class Course(models.Model):
    class CourseType(models.TextChoices):
        THEORY = "Theory", "Theory"
        LAB = "Lab", "Lab"
        PROJECT = "Project", "Project"
        VIVA = "Viva-Voce", "Viva-Voce"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="courses")
    code = models.CharField(max_length=20, unique=True)
    title = models.CharField(max_length=200)
    credit = models.DecimalField(max_digits=4, decimal_places=2, default=3.00)
    semester_code = models.CharField(max_length=10, default="1Y1S")  # 1Y1S..3Y2S
    course_type = models.CharField(max_length=20, choices=CourseType.choices, default=CourseType.THEORY)
    theory_hours = models.DecimalField(max_digits=4, decimal_places=2, default=3.00)
    lab_hours = models.DecimalField(max_digits=4, decimal_places=2, default=0.00)
    prerequisite = models.CharField(max_length=200, blank=True, default="")
    offering_department = models.CharField(max_length=120, default="Computer Science and Engineering")
    level = models.CharField(max_length=10, choices=Program.Level.choices, default=Program.Level.BSC)

    class Meta:
        ordering = ["semester_code", "code"]

    def __str__(self) -> str:
        return f"{self.code} - {self.title}"


class CourseOffering(models.Model):
    """Core 'Who Taught What' entity linking Course + Semester + Session + Teacher."""
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="offerings")
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="taught_offerings",
    )
    semester_label = models.CharField(max_length=40)  # e.g. 1st Year 1st Semester
    year = models.PositiveIntegerField()
    section = models.CharField(max_length=10, default="A")

    class Meta:
        ordering = ["-year", "semester_label", "section"]

    def __str__(self) -> str:
        teacher_name = self.teacher.full_name if self.teacher else "TBA"
        return f"{self.course.code} ({self.semester_label} {self.year}) - {teacher_name}"


class SemesterResult(models.Model):
    """MBSTU Regular or Backlog Grade Sheet (e.g. GS CE24029 1Y1S or GS CE24029 1Y1S BL)."""
    student = models.ForeignKey(
        "accounts.StudentProfile", on_delete=models.CASCADE, related_name="semester_results"
    )
    serial_no = models.CharField(max_length=50)  # GS CE24029 1Y1S / GS CE24029 1Y1S BL
    semester_code = models.CharField(max_length=20)  # 1Y1S, 1Y2S, 2Y1S, 2Y2S
    exam_title = models.CharField(max_length=160)
    held_in = models.CharField(max_length=60)
    is_backlog = models.BooleanField(default=False)
    exam_session_name = models.CharField(max_length=20, blank=True, default="")
    gpa = models.DecimalField(max_digits=4, decimal_places=2)
    cgpa = models.DecimalField(max_digits=4, decimal_places=2)
    credits_taken = models.DecimalField(max_digits=5, decimal_places=2)
    credits_earned = models.DecimalField(max_digits=5, decimal_places=2)
    publication_date = models.CharField(max_length=30, default="26.08.2025")
    issue_date = models.CharField(max_length=30, default="15.09.2025")

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        tag = " (Backlog)" if self.is_backlog else ""
        return f"{self.student.student_id} - {self.semester_code}{tag}"


class CourseGrade(models.Model):
    semester_result = models.ForeignKey(
        SemesterResult, on_delete=models.CASCADE, related_name="course_grades"
    )
    course_code = models.CharField(max_length=20)
    course_title = models.CharField(max_length=200)
    teacher_name = models.CharField(max_length=150, default="Professor Dr. Mehedi Hasan Talukder")
    teacher_department = models.CharField(max_length=100, default="Computer Science and Engineering")
    is_non_departmental = models.BooleanField(default=False)
    credit = models.DecimalField(max_digits=4, decimal_places=2)
    letter_grade = models.CharField(max_length=5)  # A+, A, A-, B+, ..., F
    grade_point = models.DecimalField(max_digits=4, decimal_places=2)
    status = models.CharField(max_length=30, default="Passed")  # Passed / Failed / Backlog Cleared

    def __str__(self) -> str:
        return f"{self.course_code}: {self.letter_grade}"

class FacultyMember(models.Model):
    """Official Department Faculty Directory (seeded from cse.mbstu.ac.bd)."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="faculty_members")
    full_name = models.CharField(max_length=150)
    designation = models.CharField(max_length=120)
    is_chairman = models.BooleanField(default=False)
    on_leave = models.BooleanField(default=False)
    email = models.EmailField(blank=True)
    photo_url = models.URLField(blank=True)
    display_order = models.PositiveIntegerField(default=10)

    class Meta:
        ordering = ["-is_chairman", "display_order", "full_name"]

    def __str__(self) -> str:
        return f"{self.full_name} ({self.designation})"


class BatchRoster(models.Model):
    """Official batch student list per session (e.g. all 61 students of 2023-24 including Re-Ad)."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="batch_roster")
    session = models.ForeignKey(AcademicSession, on_delete=models.CASCADE, related_name="roster_students")
    student_id = models.CharField(max_length=20)
    full_name = models.CharField(max_length=150)
    is_readmission = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=1)

    class Meta:
        ordering = ["display_order", "student_id"]
        unique_together = ("department", "session", "student_id")

    def __str__(self) -> str:
        suffix = " (Re-Ad)" if self.is_readmission else ""
        return f"{self.student_id} - {self.full_name}{suffix}"


class CTMarksSheet(models.Model):
    """Official MBSTU Class Participation (10%) + Class Test/HW/Assignment (30%) = Total (40%) sheet."""
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="ct_sheets")
    session = models.ForeignKey(AcademicSession, on_delete=models.CASCADE, related_name="ct_sheets")
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name="ct_sheets")
    examiner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="ct_sheets"
    )
    examiner_name = models.CharField(max_length=150, blank=True, default="")
    exam_title = models.CharField(
        max_length=200,
        default="2nd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025",
    )
    full_marks = models.PositiveIntegerField(default=40)
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.DRAFT)
    manual_register_forwarded = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    was_edited_after_publish = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("department", "session", "course")

    def __str__(self) -> str:
        return f"{self.course.code} ({self.session.name}) - {self.status}"


class CTMarkEntry(models.Model):
    sheet = models.ForeignKey(CTMarksSheet, on_delete=models.CASCADE, related_name="entries")
    student_id = models.CharField(max_length=20)
    student_name = models.CharField(max_length=150)
    is_readmission = models.BooleanField(default=False)
    display_order = models.PositiveIntegerField(default=1)
    class_participation = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)  # out of 10
    ct_hw_assignment = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)  # out of 30
    remarks = models.CharField(max_length=120, blank=True, default="")

    class Meta:
        ordering = ["display_order", "student_id"]
        unique_together = ("sheet", "student_id")

    @property
    def total_marks(self):
        if self.class_participation is None and self.ct_hw_assignment is None:
            return None
        return round(float(self.class_participation or 0) + float(self.ct_hw_assignment or 0), 2)


class KnowledgeResource(models.Model):
    """Central Knowledge Hub item: PYQs, Senior Notes, Lecture Slides, CT Questions, Books, Labs, Templates."""
    class ResourceType(models.TextChoices):
        PYQ = "PYQ", "PYQ"
        SENIOR_NOTE = "Senior Note", "Senior Note"
        SLIDES = "Lecture Slides", "Lecture Slides"
        CT_QUESTIONS = "CT Questions", "CT Questions"
        BOOK = "Reference Book", "Reference Book"
        LAB = "Lab / Project", "Lab / Project"
        TEMPLATE = "Cover Template", "Cover Template"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="knowledge_resources")
    course = models.ForeignKey(Course, on_delete=models.SET_NULL, null=True, blank=True, related_name="knowledge_resources")
    course_code = models.CharField(max_length=25, default="CSE")
    semester_code = models.CharField(max_length=10, default="1Y1S")
    title = models.CharField(max_length=240)
    resource_type = models.CharField(max_length=30, choices=ResourceType.choices, default=ResourceType.PYQ)
    teacher_name = models.CharField(max_length=150, blank=True, default="")
    contributor = models.CharField(max_length=120, blank=True, default="Dept. Archive")
    batch_label = models.CharField(max_length=60, blank=True, default="21st Batch (2023-24)")
    archive_rel_path = models.CharField(max_length=400, blank=True, default="")
    external_url = models.URLField(blank=True, default="")
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="knowledge_submissions"
    )
    zip_bundle = models.ForeignKey(
        "SeniorZipBundle", on_delete=models.SET_NULL, null=True, blank=True, related_name="resources"
    )
    is_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["semester_code", "course_code", "resource_type", "title"]

    def __str__(self) -> str:
        return f"[{self.semester_code}] {self.course_code} - {self.title}"


class SeniorZipBundle(models.Model):
    """Supports 2-3GB chunked ZIP uploads from seniors/contributors with AI folder classification,
    uploader verification, and Seminar Librarian final approval.
    """
    class Status(models.TextChoices):
        UPLOADING = "UPLOADING", "Uploading Chunks"
        AWAITING_UPLOADER = "AWAITING_UPLOADER", "AI Classified — Awaiting Uploader Verification"
        PENDING_LIBRARIAN = "PENDING_LIBRARIAN", "Uploader Confirmed — Pending Librarian Approval"
        PUBLISHED = "PUBLISHED", "Approved & Published"
        REJECTED = "REJECTED", "Rejected"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="zip_bundles")
    uploader = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="uploaded_zip_bundles"
    )
    title = models.CharField(max_length=240)
    year_label = models.CharField(max_length=30, default="2nd Year")  # 1st Year | 2nd Year | 3rd Year
    file_name = models.CharField(max_length=255)
    file_path = models.CharField(max_length=500, blank=True, default="")
    file_size_bytes = models.BigIntegerField(default=0)
    ai_classification = models.JSONField(default=list, blank=True)  # [{folder_path, course_code, semester_code, resource_type, file_count}]
    status = models.CharField(max_length=25, choices=Status.choices, default=Status.UPLOADING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.title} ({self.status})"


class ConsultationSlot(models.Model):
    """Teacher consultation hours for Student/Alumni booking."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="consultation_slots")
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="consultation_slots"
    )
    day_of_week = models.CharField(max_length=30)
    time_range = models.CharField(max_length=60)
    room = models.CharField(max_length=60)
    is_active = models.BooleanField(default=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.teacher.full_name} ({self.day_of_week} {self.time_range})"


class ConsultationBooking(models.Model):
    """Student/Alumni books a slot -> Teacher approves or rejects."""
    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Teacher Approval"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Canceled by Teacher"

    slot = models.ForeignKey(ConsultationSlot, on_delete=models.CASCADE, related_name="bookings")
    requester = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="consultation_bookings"
    )
    topic = models.CharField(max_length=200, blank=True, default="")
    status = models.CharField(max_length=15, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class LibraryBook(models.Model):
    """Official CSE Seminar Library book catalog seeded from MBSTU CSE 1st-3rd Year Syllabus PDFs."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="library_books")
    title = models.CharField(max_length=260)
    author = models.CharField(max_length=240, blank=True, default="")
    edition = models.CharField(max_length=40, blank=True, default="")
    publisher = models.CharField(max_length=160, blank=True, default="")
    year = models.CharField(max_length=20, blank=True, default="")
    course_codes = models.CharField(max_length=160, blank=True, default="")  # e.g. "CSE1101, CSE1203"
    semester_code = models.CharField(max_length=20, blank=True, default="1Y1S")
    total_copies = models.PositiveIntegerField(default=4)
    available_copies = models.PositiveIntegerField(default=3)
    shelf_location = models.CharField(max_length=60, blank=True, default="CSE Seminar Room")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["semester_code", "course_codes", "title"]

    def __str__(self) -> str:
        return f"{self.title} ({self.course_codes})"


class LibraryBookRequest(models.Model):
    """Unavailable / never-purchased book request for CSE Seminar Library."""
    class Status(models.TextChoices):
        REQUESTED = "REQUESTED", "Requested"
        AVAILABLE = "AVAILABLE", "Available in Library"

    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="library_requests")
    title = models.CharField(max_length=250)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="library_requests"
    )
    base_votes = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.REQUESTED)
    available_note = models.CharField(max_length=255, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return self.title


class LibraryBookUpvote(models.Model):
    """Enforces strictly ONE upvote per user/student ID per book request."""
    book_request = models.ForeignKey(LibraryBookRequest, on_delete=models.CASCADE, related_name="upvotes")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="library_upvotes")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("book_request", "user")


class PhysicalMarksheetNotice(models.Model):
    """ID-based Physical Marksheet Collection Notice posted by the Seminar Librarian.
    Strictly tied to exact Student IDs (Regular + cross-session Backlog candidates who sat for that exam),
    NOT session-wide, so a 2021-22 student who sat for a 1Y2S backlog exam with 2023-24 is notified!
    """
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="marksheet_notices")
    exam_title = models.CharField(max_length=220)
    semester_code = models.CharField(max_length=25, blank=True, default="")
    message = models.TextField(blank=True, default="")
    target_student_ids = models.JSONField(default=list)
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="marksheet_notices"
    )
    posted_by_name = models.CharField(max_length=150, default="CSE Seminar Librarian")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"Physical Marksheet: {self.exam_title} ({len(self.target_student_ids)} IDs)"


class DepartmentNotice(models.Model):
    """Targeted Notice Board with optional PDF/Image/Doc attachment from Staff, Register, or Chairman."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="notices")
    title = models.CharField(max_length=240)
    body = models.TextField(blank=True, default="")
    target_role = models.CharField(max_length=30, default="STUDENT")  # STUDENT | TEACHER | ALUMNI | ALL
    target_program = models.CharField(max_length=20, default="BSc")   # BSc | MSc | All
    target_session = models.CharField(max_length=30, default="All")
    posted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="posted_notices"
    )
    posted_by_name = models.CharField(max_length=150, default="CSE Departmental Register 1")
    attachment_name = models.CharField(max_length=200, blank=True, default="")
    attachment_data = models.TextField(blank=True, default="")
    is_pinned = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-is_pinned", "-created_at"]

    def __str__(self) -> str:
        return self.title


class Notification(models.Model):
    """Targeted in-app notifications (Notice published, CT Marks published, Consultation update, Knowledge approval)."""
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications"
    )
    title = models.CharField(max_length=200)
    message = models.TextField(blank=True, default="")
    link = models.CharField(max_length=200, blank=True, default="/dashboard")
    category = models.CharField(max_length=40, default="GENERAL")  # NOTICE | CT_MARKS | CONSULTATION | KNOWLEDGE
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"To {self.recipient.username}: {self.title}"


class PublishedResultRecord(models.Model):
    """Master result staging table populated when Exam Controller publishes a Result PDF.
    - Immediately updates any currently registered StudentProfile matching student_id.
    - Holds results for unregistered IDs so the moment they register, all previous results & CGPA appear automatically!
    - Supports both Regular and cross-session Backlog candidates from the same Result PDF.
    """
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="published_results")
    student_id = models.CharField(max_length=30, db_index=True)
    candidate_name = models.CharField(max_length=150, blank=True, default="")
    semester_code = models.CharField(max_length=25)  # e.g. 1Y1S, 1Y2S, 2Y1S, 1Y1S BL
    base_semester_code = models.CharField(max_length=10, default="1Y1S")
    exam_title = models.CharField(max_length=200)
    held_in = models.CharField(max_length=80, blank=True, default="")
    publication_date = models.CharField(max_length=30, default="26.08.2025")
    is_backlog = models.BooleanField(default=False)
    credits_taken = models.DecimalField(max_digits=5, decimal_places=2, default=19.75)
    credits_earned = models.DecimalField(max_digits=5, decimal_places=2, default=19.75)
    lost_courses = models.CharField(max_length=255, blank=True, default="")
    gpa = models.DecimalField(max_digits=4, decimal_places=2)
    letter_grade = models.CharField(max_length=5, default="A")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["base_semester_code", "is_backlog", "student_id"]
        unique_together = ("department", "student_id", "semester_code", "is_backlog")

    def __str__(self) -> str:
        tag = "Backlog" if self.is_backlog else "Regular"
        return f"{self.student_id} - {self.semester_code} ({tag}): {self.gpa}"


class Classroom(models.Model):
    """Google Classroom-style course room auto-created from official Teacher Allotment / Class Routine."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="classrooms")
    session = models.ForeignKey(AcademicSession, on_delete=models.CASCADE, related_name="classrooms")
    course = models.ForeignKey(Course, on_delete=models.SET_NULL, null=True, blank=True, related_name="classrooms")
    course_code = models.CharField(max_length=20)
    course_title = models.CharField(max_length=200)
    semester_code = models.CharField(max_length=10, default="3Y1S")
    teacher = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="teaching_classrooms"
    )
    teacher_name = models.CharField(max_length=150, blank=True, default="")
    teacher_initial = models.CharField(max_length=15, blank=True, default="")
    join_code = models.CharField(max_length=16, unique=True)
    theme_color = models.CharField(max_length=20, default="navy")
    schedule_summary = models.CharField(max_length=300, blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["semester_code", "course_code"]
        unique_together = ("department", "session", "course_code")

    def __str__(self) -> str:
        return f"{self.course_code} ({self.session.name}) - {self.teacher_name}"


class ClassroomPost(models.Model):
    class PostType(models.TextChoices):
        ANNOUNCEMENT = "ANNOUNCEMENT", "Announcement"
        SLIDE = "SLIDE", "Lecture Slide"
        ASSIGNMENT = "ASSIGNMENT", "Assignment"
        MATERIAL = "MATERIAL", "Study Material"
        LAB = "LAB", "Lab Sheet"

    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name="posts")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    author_name = models.CharField(max_length=150)
    post_type = models.CharField(max_length=20, choices=PostType.choices, default=PostType.ANNOUNCEMENT)
    title = models.CharField(max_length=220)
    body = models.TextField(blank=True, default="")
    attachment_url = models.TextField(blank=True, default="")
    attachment_name = models.CharField(max_length=200, blank=True, default="")
    due_date = models.CharField(max_length=60, blank=True, default="")
    points = models.PositiveIntegerField(default=10)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ClassroomComment(models.Model):
    post = models.ForeignKey(ClassroomPost, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    author_name = models.CharField(max_length=150)
    author_role = models.CharField(max_length=30, blank=True, default="")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class AssignmentSubmission(models.Model):
    post = models.ForeignKey(ClassroomPost, on_delete=models.CASCADE, related_name="submissions")
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="classroom_submissions")
    student_id_code = models.CharField(max_length=30)
    student_name = models.CharField(max_length=150)
    submission_text = models.TextField(blank=True, default="")
    attachment_url = models.TextField(blank=True, default="")
    attachment_name = models.CharField(max_length=200, blank=True, default="")
    grade = models.CharField(max_length=20, blank=True, default="")
    feedback = models.TextField(blank=True, default="")
    submitted_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("post", "student")
        ordering = ["-submitted_at"]


class ProjectAllocation(models.Model):
    """Official Project Supervisor Allocation per Semester (e.g. CSE2114 2Y1S, CSE3116 3Y1S)."""
    department = models.ForeignKey(Department, on_delete=models.CASCADE, related_name="project_allocations")
    session = models.ForeignKey(AcademicSession, on_delete=models.CASCADE, related_name="project_allocations")
    semester_code = models.CharField(max_length=10, default="3Y1S")  # e.g. 2Y1S, 3Y1S
    course_code = models.CharField(max_length=20, default="CSE3116")
    course_title = models.CharField(max_length=200, default="Software Development Project-II and Industrial Tour")
    student_id = models.CharField(max_length=30, db_index=True)
    student_name = models.CharField(max_length=150, blank=True, default="")
    supervisor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="supervised_projects"
    )
    supervisor_name = models.CharField(max_length=150)
    project_note = models.CharField(max_length=255, blank=True, default="C++ or Java")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["semester_code", "student_id"]
        unique_together = ("department", "session", "course_code", "student_id")

    def __str__(self) -> str:
        return f"{self.student_id} ({self.course_code} {self.semester_code}) -> {self.supervisor_name}"