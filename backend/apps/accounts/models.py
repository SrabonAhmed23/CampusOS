from django.contrib.auth.models import AbstractUser
from django.db import models


def normalize_blood_group(raw: str) -> str:
    """Normalize any blood group input (A+, A +ve, A(+ve), A positive, ab-, etc.) into 'A (+ve)' / 'AB (-ve)'."""
    import re
    s = (raw or "").strip()
    if not s:
        return ""
    compact = re.sub(r"[\s()]+", "", s).upper()
    m = re.match(r"^(AB|A|B|O)(\+VE|-VE|\+|-|POSITIVE|NEGATIVE|POS|NEG)$", compact)
    if not m:
        return s
    group, sign = m.group(1), m.group(2)
    is_pos = sign in ("+", "+VE", "POSITIVE", "POS")
    return f"{group} (+ve)" if is_pos else f"{group} (-ve)"


class User(AbstractUser):
    """MBSTU CampusOS OOP User model with Departmental & Hall Roles + Email Verification."""

    class Role(models.TextChoices):
        STUDENT = "STUDENT", "Student"
        TEACHER = "TEACHER", "Teacher"
        ALUMNI = "ALUMNI", "Alumni"
        SEMINAR_LIBRARIAN = "LIBRARIAN", "Seminar Librarian"
        EXAM_CONTROLLER = "EXAM_CONTROLLER", "Batch Exam Controller (Teacher)"
        DEPT_REGISTER = "REGISTRAR", "Departmental Register"
        CHAIRMAN = "CHAIRMAN", "Department Chairman"
        HALL_PROVOST = "HALL_PROVOST", "Hall Provost"
        SUPER_ADMIN = "SUPER_ADMIN", "System Admin"

    class ApprovalStatus(models.TextChoices):
        PENDING = "PENDING", "Pending Chairman / Admin Review"
        FORWARDED_TO_REGISTER = "FORWARDED_TO_REGISTER", "Forwarded to Departmental Register"
        APPROVED = "APPROVED", "Approved"
        REJECTED = "REJECTED", "Rejected"

    role = models.CharField(max_length=24, choices=Role.choices, default=Role.STUDENT)
    gender = models.CharField(
        max_length=10,
        choices=[("MALE", "Male"), ("FEMALE", "Female")],
        blank=True,
        default="",
    )
    full_name = models.CharField(max_length=150, blank=True)
    father_name = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=25, blank=True)
    nid_or_birth_id = models.CharField(max_length=40, blank=True)
    blood_group = models.CharField(max_length=15, blank=True)
    department = models.ForeignKey(
        "departments.Department",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
    )
    managed_hall = models.ForeignKey(
        "departments.ResidentialHall",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="provosts",
        help_text="Assigned hall for Hall Provost role",
    )
    email_verified = models.BooleanField(default=True)
    email_verification_token = models.CharField(max_length=64, blank=True)
    email_otp_code = models.CharField(max_length=6, blank=True, default="")
    email_otp_expires_at = models.DateTimeField(null=True, blank=True)
    email_otp_resend_count = models.PositiveSmallIntegerField(default=0)
    email_otp_cooldown_until = models.DateTimeField(null=True, blank=True)
    password_reset_token = models.CharField(max_length=64, blank=True)
    password_reset_otp_code = models.CharField(max_length=6, blank=True, default="")
    password_reset_otp_expires_at = models.DateTimeField(null=True, blank=True)
    password_reset_otp_resend_count = models.PositiveSmallIntegerField(default=0)
    password_reset_otp_cooldown_until = models.DateTimeField(null=True, blank=True)
    photo_data = models.TextField(blank=True, help_text="Profile/ID photo URL or base64 data URI")
    approval_status = models.CharField(
        max_length=30,
        choices=ApprovalStatus.choices,
        default=ApprovalStatus.APPROVED,
    )
    approved_by = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="approved_users",
    )
    approval_note = models.TextField(blank=True)

    def save(self, *args, **kwargs):
        if not self.full_name:
            self.full_name = f"{self.first_name} {self.last_name}".strip() or self.username
        if self.blood_group:
            self.blood_group = normalize_blood_group(self.blood_group)
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.full_name} ({self.get_role_display()})"


class StudentProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="student_profile")
    student_id = models.CharField(max_length=30, unique=True)
    program = models.ForeignKey("departments.Program", on_delete=models.SET_NULL, null=True, blank=True)
    session = models.ForeignKey("departments.AcademicSession", on_delete=models.SET_NULL, null=True, blank=True)
    hall = models.ForeignKey("departments.ResidentialHall", on_delete=models.SET_NULL, null=True, blank=True)
    is_residential = models.BooleanField(default=False)
    valid_till = models.CharField(max_length=30, default="June 2030")
    section = models.CharField(max_length=10, default="A")
    current_semester = models.CharField(max_length=10, blank=True, default="")
    ucam_registered = models.BooleanField(default=False)
    admit_card_approved = models.BooleanField(default=False)
    admit_card_rejected = models.BooleanField(default=False)
    admit_card_rejection_comment = models.TextField(blank=True, default="")
    id_card_approved = models.BooleanField(default=False)
    admit_card_approved_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="approved_admits"
    )
    current_exam_title = models.CharField(
        max_length=160, default="3rd Year 1st Semester B.Sc. (Engg.) Final Examination, 2026"
    )
    current_exam_held_in = models.CharField(max_length=80, blank=True, default="January - February 2027")
    current_exam_start_date = models.CharField(max_length=30, default="31-01-2027")
    regular_courses = models.TextField(default="CSE2201,CSE2202,CSE2203,CSE2204,CSE2205,CSE2206,CSE2207,CSE2208,CSE2209,CSE2210,CSE2211,CSE2213", blank=True)
    backlog_courses = models.TextField(blank=True)
    special_courses = models.TextField(blank=True)
    is_alumni = models.BooleanField(default=False)
    alumni_requested = models.BooleanField(default=False)
    alumni_rejected = models.BooleanField(default=False)
    alumni_rejection_comment = models.TextField(blank=True, default="")
    passing_year = models.PositiveIntegerField(null=True, blank=True)
    company = models.CharField(max_length=120, blank=True)
    job_title = models.CharField(max_length=120, blank=True)

    def total_earned_credits(self):
        return sum(float(r.credits_earned) for r in self.semester_results.all())

    def total_attempted_credits(self):
        return sum(float(r.credits_taken) for r in self.semester_results.all())

    def compute_credit_weighted_cgpa(self) -> float:
        """True MBSTU credit-weighted CGPA: sum(credit * grade_point) / sum(earned_credits).
        If a failed (F) course is later cleared in a Backlog/Special exam, the latest passed grade replaces F.
        """
        best_by_course: dict[str, tuple[float, float]] = {}
        for sem in self.semester_results.prefetch_related("course_grades").all():
            for cg in sem.course_grades.all():
                gp = float(cg.grade_point)
                cr = float(cg.credit)
                if cg.letter_grade.upper() == "F" or gp <= 0:
                    continue
                best_by_course[cg.course_code] = (cr, gp)
        total_credits = sum(cr for cr, _ in best_by_course.values())
        if total_credits <= 0:
            return 0.0
        total_points = sum(cr * gp for cr, gp in best_by_course.values())
        return round(total_points / total_credits, 2)

    def is_eligible_for_alumni(self) -> bool:
        req = float(self.session.required_credits) if self.session else 160.0
        return self.total_earned_credits() >= req

    def __str__(self) -> str:
        return f"{self.student_id} - {self.user.full_name}"


class TeacherProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="teacher_profile")
    designation = models.CharField(max_length=100, default="Lecturer")
    room_no = models.CharField(max_length=30, blank=True)
    exam_controller_session = models.ForeignKey(
        "departments.AcademicSession",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )

    def __str__(self) -> str:
        return f"{self.user.full_name} ({self.designation})"


class ChairmanChangeRequest(models.Model):
    """Governance check: Chairman's sensitive changes require Batch Exam Controller pre-approval."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Batch Exam Controller Pre-Approval"
        APPROVED = "APPROVED", "Pre-Approved & Applied"
        REJECTED = "REJECTED", "Rejected by Batch Exam Controller"

    department = models.ForeignKey("departments.Department", on_delete=models.CASCADE)
    requested_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name="chairman_requests")
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="examctrl_reviews")
    change_type = models.CharField(max_length=50)  # UPDATE_SESSION_CREDITS | ADMIT_OVERRIDE | ALUMNI_OVERRIDE
    summary = models.CharField(max_length=255)
    payload = models.JSONField(default=dict)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class AuditLog(models.Model):
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    actor_role = models.CharField(max_length=30, blank=True)
    department = models.ForeignKey("departments.Department", on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=120)
    target = models.CharField(max_length=200, blank=True)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

class IDCardCorrectionRequest(models.Model):
    """Student submits photo + corrected info -> Departmental Register approves & auto-updates profile."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending Departmental Register Review"
        APPROVED = "APPROVED", "Approved & Profile Updated"
        REJECTED = "REJECTED", "Rejected"

    student = models.ForeignKey(StudentProfile, on_delete=models.CASCADE, related_name="id_correction_requests")
    proposed_full_name = models.CharField(max_length=150, blank=True)
    proposed_father_name = models.CharField(max_length=150, blank=True)
    proposed_nid_or_birth_id = models.CharField(max_length=40, blank=True)
    proposed_blood_group = models.CharField(max_length=15, blank=True)
    proposed_photo_data = models.TextField(blank=True)
    note = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    reviewed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]