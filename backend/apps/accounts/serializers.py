import uuid
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from apps.departments.models import Department, AcademicSession, ResidentialHall, Program, SemesterResult, CourseGrade
from .models import User, StudentProfile, TeacherProfile, ChairmanChangeRequest, AuditLog, IDCardCorrectionRequest


class CampusTokenObtainPairSerializer(TokenObtainPairSerializer):
    """Allows login with Username/Student ID OR Email; requires verified email + approval."""

    def validate(self, attrs):
        identifier = (attrs.get("username") or "").strip()
        if "@" in identifier:
            matched = User.objects.filter(email__iexact=identifier).first()
            if matched:
                attrs["username"] = matched.username

        data = super().validate(attrs)
        user: User = self.user
        if not user.is_superuser:
            if not user.email_verified:
                raise serializers.ValidationError(
                    "Please verify your email first by clicking the verification link sent to your email."
                )
            if user.approval_status == User.ApprovalStatus.PENDING:
                raise serializers.ValidationError(
                    "Your registration is pending approval from the Department Chairman / Admin."
                )
            if user.approval_status == User.ApprovalStatus.FORWARDED_TO_REGISTER:
                raise serializers.ValidationError(
                    "Your registration was forwarded by the Chairman to the Departmental Register for final verification."
                )
            if user.approval_status == User.ApprovalStatus.REJECTED:
                raise serializers.ValidationError("Your registration was rejected. Contact the department office.")
        return data


class CourseGradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CourseGrade
        fields = ["id", "course_code", "course_title", "teacher_name", "teacher_department", "is_non_departmental", "credit", "letter_grade", "grade_point", "status"]


class SemesterResultSerializer(serializers.ModelSerializer):
    course_grades = CourseGradeSerializer(many=True, read_only=True)

    class Meta:
        model = SemesterResult
        fields = [
            "id", "serial_no", "semester_code", "exam_title", "held_in", "is_backlog",
            "gpa", "cgpa", "credits_taken", "credits_earned",
            "publication_date", "issue_date", "course_grades",
        ]


class UserSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    managed_hall_name = serializers.CharField(source="managed_hall.name", read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)
    student_profile_data = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "full_name", "father_name", "role", "role_display",
            "phone", "nid_or_birth_id", "blood_group",
            "department", "department_code", "department_name", "managed_hall_name",
            "photo_data", "email_verified", "approval_status", "approval_note", "student_profile_data",
        ]

    def get_student_profile_data(self, obj: User):
        if not hasattr(obj, "student_profile"):
            return None
        sp: StudentProfile = obj.student_profile
        results = list(sp.semester_results.prefetch_related("course_grades").all())
        latest = results[-1] if results else None
        weighted_cgpa = sp.compute_credit_weighted_cgpa()
        return {
            "id": sp.id,
            "student_id": sp.student_id,
            "program_name": sp.program.name if sp.program else "Undergraduate",
            "program_level": sp.program.get_level_display() if sp.program else "Undergraduate",
            "session_name": sp.session.name if sp.session else "",
            "batch_label": sp.session.batch_label if sp.session else "",
            "required_credits": float(sp.session.required_credits) if sp.session else 160.0,
            "hall_name": sp.hall.name if sp.hall else "Not Assigned",
            "hall_phone": sp.hall.phone if sp.hall else "+88-0921-62410",
            "is_residential": sp.is_residential,
            "valid_till": sp.valid_till,
            "section": sp.section,
            "total_attempted_credit": round(sp.total_attempted_credits(), 2),
            "total_earned_credit": round(sp.total_earned_credits(), 2),
            "latest_gpa": float(latest.gpa) if latest else 0.0,
            "cgpa": float(latest.cgpa) if latest else 0.0,
            "latest_cgpa": float(latest.gpa) if latest else 0.0,
            "average_cgpa": weighted_cgpa,
            "ucam_registered": sp.ucam_registered,
            "admit_card_approved": sp.admit_card_approved,
            "admit_card_rejected": sp.admit_card_rejected,
            "admit_card_rejection_comment": sp.admit_card_rejection_comment,
            "id_card_approved": sp.id_card_approved,
            "current_exam_title": sp.current_exam_title,
            "current_exam_start_date": sp.current_exam_start_date,
            "regular_courses": sp.regular_courses,
            "backlog_courses": sp.backlog_courses,
            "special_courses": sp.special_courses,
            "is_alumni": sp.is_alumni,
            "alumni_requested": sp.alumni_requested,
            "alumni_rejected": sp.alumni_rejected,
            "alumni_rejection_comment": sp.alumni_rejection_comment,
            "is_eligible_for_alumni": sp.is_eligible_for_alumni(),
            "semester_results": SemesterResultSerializer(results, many=True).data,
        }


class RegisterSerializer(serializers.ModelSerializer):
    username = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=4)
    student_id = serializers.CharField(required=False, allow_blank=True)
    department_code = serializers.CharField(required=False, default="CSE")
    session_name = serializers.CharField(required=False, allow_blank=True)
    hall_id = serializers.IntegerField(required=False, allow_null=True)

    class Meta:
        model = User
        fields = [
            "username", "email", "password", "full_name", "father_name",
            "role", "phone", "nid_or_birth_id", "blood_group",
            "student_id", "department_code", "session_name", "hall_id",
        ]

    def validate(self, attrs):
        role = attrs.get("role", User.Role.STUDENT)
        if role not in (User.Role.STUDENT, User.Role.ALUMNI):
            raise serializers.ValidationError(
                {"role": "Only Student and Alumni can self-register. Other roles are created by Admin / Chairman."}
            )
        dept_code = (attrs.get("department_code") or "CSE").upper()
        student_id = (attrs.get("student_id") or "").strip().upper()
        session_name = (attrs.get("session_name") or "").strip()

        dept = Department.objects.filter(code=dept_code).first()
        if not dept:
            raise serializers.ValidationError({"department_code": f"Unknown department: {dept_code}"})
        attrs["_dept"] = dept

        if not student_id:
            raise serializers.ValidationError({"student_id": f"Student ID is required (e.g. {dept.id_prefix}24029)."})
        if not student_id.startswith(dept.id_prefix):
            raise serializers.ValidationError(
                {"student_id": f"For {dept.code}, Student ID must start with '{dept.id_prefix}' (e.g. {dept.id_prefix}24029)."}
            )
        if StudentProfile.objects.filter(student_id=student_id).exists() or User.objects.filter(username=student_id).exists():
            raise serializers.ValidationError({"student_id": "This Student ID is already registered."})
        attrs["username"] = student_id

        if role == User.Role.ALUMNI:
            attrs["father_name"] = ""
            attrs["nid_or_birth_id"] = ""
            attrs["blood_group"] = ""
            attrs["hall_id"] = None

        if session_name:
            sess = AcademicSession.objects.filter(name=session_name).first()
            if not sess:
                raise serializers.ValidationError({"session_name": "Invalid academic session."})
            attrs["_session"] = sess
        return attrs

    def create(self, validated_data):
        dept = validated_data.pop("_dept")
        sess = validated_data.pop("_session", None)
        validated_data.pop("department_code", None)
        validated_data.pop("session_name", None)
        hall_id = validated_data.pop("hall_id", None)
        student_id = (validated_data.pop("student_id", "") or "").strip().upper()
        password = validated_data.pop("password")

        token = uuid.uuid4().hex
        user = User(
            **validated_data,
            department=dept,
            email_verified=False,
            email_verification_token=token,
            approval_status=User.ApprovalStatus.PENDING,
        )
        user.set_password(password)
        user.save()

        program = Program.objects.filter(department=dept, level=Program.Level.BSC).first()
        hall = ResidentialHall.objects.filter(id=hall_id).first() if hall_id else None
        StudentProfile.objects.create(
            user=user,
            student_id=student_id,
            program=program,
            session=sess,
            hall=hall,
            alumni_requested=(user.role == User.Role.ALUMNI),
        )
        return user


class ChairmanChangeRequestSerializer(serializers.ModelSerializer):
    requested_by_name = serializers.CharField(source="requested_by.full_name", read_only=True)
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = ChairmanChangeRequest
        fields = [
            "id", "department_code", "requested_by_name", "reviewed_by_name",
            "change_type", "summary", "payload", "status", "created_at",
        ]


class AuditLogSerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True)
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = AuditLog
        fields = ["id", "actor_name", "actor_role", "department_code", "action", "target", "details", "created_at"]

class IDCardCorrectionRequestSerializer(serializers.ModelSerializer):
    student_id = serializers.CharField(source="student.student_id", read_only=True)
    current_full_name = serializers.CharField(source="student.user.full_name", read_only=True)
    department_code = serializers.CharField(source="student.user.department.code", read_only=True)

    class Meta:
        model = IDCardCorrectionRequest
        fields = [
            "id", "student_id", "current_full_name", "department_code",
            "proposed_full_name", "proposed_father_name", "proposed_nid_or_birth_id",
            "proposed_blood_group", "proposed_photo_data", "note", "status", "created_at",
        ]