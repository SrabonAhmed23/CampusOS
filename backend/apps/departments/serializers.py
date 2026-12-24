from rest_framework import serializers
from .models import (
    Department, AcademicSession, ResidentialHall, Course, CourseOffering,
    FacultyMember, CTMarksSheet, CTMarkEntry, KnowledgeResource,
    ConsultationSlot, ConsultationBooking, SeniorZipBundle,
)


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ["id", "code", "id_prefix", "name", "faculty", "is_active"]


class AcademicSessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicSession
        fields = [
            "id", "name", "short_code", "batch_number", "batch_label", "required_credits",
            "current_semester_code", "exam_title", "exam_held_in", "exam_start_date",
        ]


class ResidentialHallSerializer(serializers.ModelSerializer):
    class Meta:
        model = ResidentialHall
        fields = ["id", "name", "gender", "portal_url", "is_external_active", "phone"]


class FacultyMemberSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = FacultyMember
        fields = ["id", "department_code", "full_name", "designation", "is_chairman", "on_leave", "email", "photo_url"]


class CourseOfferingSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_title = serializers.CharField(source="course.title", read_only=True)
    teacher_name = serializers.CharField(source="teacher.full_name", read_only=True)

    class Meta:
        model = CourseOffering
        fields = ["id", "course_code", "course_title", "teacher", "teacher_name", "semester_label", "year", "section"]


class CourseSerializer(serializers.ModelSerializer):
    department_code = serializers.CharField(source="department.code", read_only=True)

    class Meta:
        model = Course
        fields = [
            "id", "code", "title", "credit", "semester_code", "course_type",
            "theory_hours", "lab_hours", "prerequisite", "offering_department",
            "level", "department", "department_code",
        ]


class CTMarkEntrySerializer(serializers.ModelSerializer):
    total_marks = serializers.ReadOnlyField()

    class Meta:
        model = CTMarkEntry
        fields = [
            "id", "student_id", "student_name", "is_readmission", "display_order",
            "class_participation", "ct_hw_assignment", "total_marks", "remarks",
        ]


class CTMarksSheetSerializer(serializers.ModelSerializer):
    course_code = serializers.CharField(source="course.code", read_only=True)
    course_title = serializers.CharField(source="course.title", read_only=True)
    course_credit = serializers.DecimalField(source="course.credit", max_digits=4, decimal_places=2, read_only=True)
    semester_code = serializers.CharField(source="course.semester_code", read_only=True)
    session_name = serializers.CharField(source="session.name", read_only=True)
    batch_label = serializers.CharField(source="session.batch_label", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True)
    entries = CTMarkEntrySerializer(many=True, read_only=True)

    class Meta:
        model = CTMarksSheet
        fields = [
            "id", "department_name", "session_name", "batch_label",
            "course_code", "course_title", "course_credit", "semester_code",
            "examiner_name", "exam_title", "full_marks", "status",
            "manual_register_forwarded", "published_at", "was_edited_after_publish", "updated_at", "entries",
        ]


class KnowledgeResourceSerializer(serializers.ModelSerializer):
    course_title = serializers.CharField(source="course.title", read_only=True, default="")
    has_local_file = serializers.SerializerMethodField()
    uploader_id = serializers.IntegerField(source="submitted_by.id", read_only=True, default=None)
    uploader_name = serializers.SerializerMethodField()
    zip_bundle_id = serializers.IntegerField(source="zip_bundle.id", read_only=True, default=None)
    zip_bundle_title = serializers.CharField(source="zip_bundle.title", read_only=True, default="")

    class Meta:
        model = KnowledgeResource
        fields = [
            "id", "course_code", "course_title", "semester_code", "title",
            "resource_type", "teacher_name", "contributor", "batch_label",
            "archive_rel_path", "external_url", "is_verified", "has_local_file",
            "uploader_id", "uploader_name", "zip_bundle_id", "zip_bundle_title",
            "created_at",
        ]

    def get_uploader_name(self, obj):
        if obj.submitted_by:
            return obj.submitted_by.full_name
        return obj.contributor or "Dept. Archive"

    def get_has_local_file(self, obj):
        if not obj.archive_rel_path:
            return False
        import os
        base = r"D:\University Years"
        full = os.path.normpath(os.path.join(base, obj.archive_rel_path))
        return full.startswith(os.path.normpath(base)) and os.path.isfile(full)


class SeniorZipBundleSerializer(serializers.ModelSerializer):
    uploader_id = serializers.IntegerField(source="uploader.id", read_only=True)
    uploader_name = serializers.CharField(source="uploader.full_name", read_only=True)
    uploader_username = serializers.CharField(source="uploader.username", read_only=True)

    class Meta:
        model = SeniorZipBundle
        fields = [
            "id", "title", "year_label", "file_name", "file_size_bytes",
            "ai_classification", "status", "uploader_id", "uploader_name",
            "uploader_username", "created_at",
        ]


class ConsultationSlotSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source="teacher.full_name", read_only=True)
    teacher_email = serializers.CharField(source="teacher.email", read_only=True)
    active_bookings = serializers.SerializerMethodField()
    bookings_count = serializers.SerializerMethodField()

    class Meta:
        model = ConsultationSlot
        fields = [
            "id", "teacher", "teacher_name", "teacher_email", "day_of_week", "time_range", "room",
            "is_active", "active_bookings", "bookings_count",
        ]

    def get_bookings_count(self, obj):
        return obj.bookings.filter(status__in=["PENDING", "APPROVED"]).count()

    def get_active_bookings(self, obj):
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if not user or not getattr(user, "is_authenticated", False):
            return []
        owns = obj.teacher_id == user.id
        if not owns and getattr(user, "role", "") != "SUPER_ADMIN":
            teacher_name = (obj.teacher.full_name or "").strip().lower()
            owns = teacher_name and teacher_name == (user.full_name or "").strip().lower()
        if not owns:
            return []
        rows = []
        for booking in obj.bookings.all():
            if booking.status not in ("PENDING", "APPROVED"):
                continue
            rows.append({
                "id": booking.id,
                "requester_name": booking.requester.full_name,
                "requester_username": booking.requester.username,
                "status": booking.status,
                "topic": booking.topic,
            })
        return rows


class ConsultationBookingSerializer(serializers.ModelSerializer):
    teacher_name = serializers.CharField(source="slot.teacher.full_name", read_only=True)
    day_of_week = serializers.CharField(source="slot.day_of_week", read_only=True)
    time_range = serializers.CharField(source="slot.time_range", read_only=True)
    room = serializers.CharField(source="slot.room", read_only=True)
    requester_name = serializers.CharField(source="requester.full_name", read_only=True)
    requester_username = serializers.CharField(source="requester.username", read_only=True)
    requester_role = serializers.CharField(source="requester.get_role_display", read_only=True)

    class Meta:
        model = ConsultationBooking
        fields = [
            "id", "slot", "teacher_name", "day_of_week", "time_range", "room",
            "requester_name", "requester_username", "requester_role",
            "topic", "status", "created_at",
        ]