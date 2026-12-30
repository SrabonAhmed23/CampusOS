from django.conf import settings
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import AuditLog, StudentProfile, User
from apps.accounts.security import (
    is_safe_subpath,
    sanitize_upload_id,
    validate_pdf_upload,
    validate_safe_data_uri,
    validate_zip_archive_safe,
)
from .models import (
    Department, AcademicSession, ResidentialHall, Course, CourseOffering,
    FacultyMember, BatchRoster, CTMarksSheet, CTMarkEntry, KnowledgeResource,
    ConsultationSlot, ConsultationBooking, LibraryBook, LibraryBookRequest, LibraryBookUpvote,
    PhysicalMarksheetNotice, DepartmentNotice, SeniorZipBundle, Notification, PublishedResultRecord,
    Classroom, ClassroomPost, ClassroomComment, AssignmentSubmission, ProjectAllocation,
)
from .library_books_seed import seed_syllabus_library_books
from .serializers import (
    DepartmentSerializer,
    AcademicSessionSerializer,
    ResidentialHallSerializer,
    FacultyMemberSerializer,
    CourseSerializer,
    CourseOfferingSerializer,
    CTMarksSheetSerializer,
    KnowledgeResourceSerializer,
    SeniorZipBundleSerializer,
    ConsultationSlotSerializer,
    ConsultationBookingSerializer,
)


class DepartmentListView(generics.ListAPIView):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    permission_classes = [permissions.AllowAny]


class SessionListView(generics.ListAPIView):
    queryset = AcademicSession.objects.all()
    serializer_class = AcademicSessionSerializer
    permission_classes = [permissions.AllowAny]


class HallListView(generics.ListAPIView):
    queryset = ResidentialHall.objects.all()
    serializer_class = ResidentialHallSerializer
    permission_classes = [permissions.AllowAny]


class FacultyListView(generics.ListAPIView):
    serializer_class = FacultyMemberSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = FacultyMember.objects.select_related("department").all()
        dept = self.request.query_params.get("department")
        if dept:
            qs = qs.filter(department__code__iexact=dept)
        return qs


class TeacherRoutineView(APIView):
    """GET /api/teacher-routine/ — Returns the authenticated teacher's official MBSTU CSE Class Routine."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .teacher_routine_data import get_teacher_routine_for_user
        return Response(get_teacher_routine_for_user(request.user))


class CourseListView(generics.ListAPIView):
    serializer_class = CourseSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        qs = Course.objects.select_related("department").all()
        dept = self.request.query_params.get("department")
        sem = self.request.query_params.get("semester")
        q = self.request.query_params.get("q")
        if dept:
            qs = qs.filter(department__code__iexact=dept)
        if sem:
            qs = qs.filter(semester_code__iexact=sem)
        if q:
            from django.db.models import Q
            qs = qs.filter(Q(code__icontains=q) | Q(title__icontains=q))
        return qs


class CourseOfferingHistoryView(generics.ListAPIView):
    serializer_class = CourseOfferingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        code = self.kwargs["code"]
        return CourseOffering.objects.select_related("course", "teacher").filter(course__code__iexact=code)


SEMESTER_EXAM_LABELS = {
    "1Y1S": "1st Year 1st Semester B.Sc. (Engg.) Final Examination 2025",
    "1Y2S": "1st Year 2nd Semester B.Sc. (Engg.) Final Examination 2025",
    "2Y1S": "2nd Year 1st Semester B.Sc. (Engg.) Final Examination 2025",
    "2Y2S": "2nd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025",
    "3Y1S": "3rd Year 1st Semester B.Sc. (Engg.) Final Examination 2025",
    "3Y2S": "3rd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025",
}


def _sync_sheet_entries_from_roster(sheet: CTMarksSheet):
    """Ensure every student in BatchRoster + approved StudentProfile for this session has an entry."""
    existing_ids = set(sheet.entries.values_list("student_id", flat=True))
    roster = BatchRoster.objects.filter(department=sheet.department, session=sheet.session).order_by("display_order", "student_id")
    to_create = []
    max_order = 0
    for r in roster:
        max_order = max(max_order, r.display_order)
        if r.student_id not in existing_ids:
            to_create.append(
                CTMarkEntry(
                    sheet=sheet,
                    student_id=r.student_id,
                    student_name=r.full_name,
                    is_readmission=r.is_readmission,
                    display_order=r.display_order,
                )
            )
            existing_ids.add(r.student_id)

    # Also include any approved StudentProfile in this session not already in BatchRoster
    extra_students = StudentProfile.objects.select_related("user").filter(
        session=sheet.session,
        user__department=sheet.department,
        user__approval_status=User.ApprovalStatus.APPROVED,
    ).order_by("student_id")
    for sp in extra_students:
        if sp.student_id not in existing_ids:
            max_order += 1
            to_create.append(
                CTMarkEntry(
                    sheet=sheet,
                    student_id=sp.student_id,
                    student_name=sp.user.full_name,
                    is_readmission=False,
                    display_order=max_order,
                )
            )
            existing_ids.add(sp.student_id)

    if to_create:
        CTMarkEntry.objects.bulk_create(to_create)


class CTMarksSheetView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        requested_session = (request.query_params.get("session") or "").strip()
        course_code = request.query_params.get("course", "CSE2205")
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        course = Course.objects.filter(code__iexact=course_code).first()
        if not dept or not course:
            return Response({"detail": "Invalid department or course."}, status=status.HTTP_404_NOT_FOUND)

        is_student_role = request.user.role in (User.Role.STUDENT, User.Role.ALUMNI)
        if is_student_role and hasattr(request.user, "student_profile"):
            sp = request.user.student_profile
            sheet = None
            # 1. Try requested session if it matches student's own session OR student has an entry in it (Re-Ad / Backlog)
            if requested_session:
                cand = (
                    CTMarksSheet.objects.select_related("course", "session", "department")
                    .prefetch_related("entries")
                    .filter(department=dept, session__name=requested_session, course=course, status=CTMarksSheet.Status.PUBLISHED)
                    .first()
                )
                if cand and (
                    (sp.session and cand.session_id == sp.session_id)
                    or cand.entries.filter(student_id__iexact=sp.student_id).exists()
                ):
                    sheet = cand
            # 2. Fallback: find any published sheet for this course containing this student ID or matching their session
            if not sheet:
                from django.db.models import Q
                sheet = (
                    CTMarksSheet.objects.select_related("course", "session", "department")
                    .prefetch_related("entries")
                    .filter(
                        Q(department=dept, session=sp.session) | Q(entries__student_id__iexact=sp.student_id),
                        course=course,
                        status=CTMarksSheet.Status.PUBLISHED,
                    )
                    .distinct()
                    .first()
                )
            if not sheet:
                sess_label = requested_session or (sp.session.name if sp.session else "2023-24")
                return Response(
                    {
                        "id": 0,
                        "department_name": dept.name,
                        "session_name": sess_label,
                        "batch_label": sp.session.batch_label if sp.session else "",
                        "course_code": course.code,
                        "course_title": course.title,
                        "course_credit": str(course.credit),
                        "semester_code": course.semester_code,
                        "examiner_name": "",
                        "exam_title": SEMESTER_EXAM_LABELS.get(course.semester_code, "B.Sc. (Engg.) Final Examination"),
                        "full_marks": 40,
                        "status": CTMarksSheet.Status.DRAFT,
                        "manual_register_forwarded": False,
                        "published_at": None,
                        "updated_at": None,
                        "was_edited_after_publish": False,
                        "entries": [],
                    }
                )
            return Response(CTMarksSheetSerializer(sheet).data)

        session_name = requested_session or "2023-24"
        session = AcademicSession.objects.filter(name=session_name).first()
        if not session:
            return Response({"detail": "Invalid session."}, status=status.HTTP_404_NOT_FOUND)

        default_examiner = request.user.full_name if request.user.role in (
            User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN
        ) else "Shisir Mia"
        try:
            start_yr = int(session.name.split("-")[0])
        except Exception:
            start_yr = 2023
        default_full = 30 if start_yr < 2022 else 40
        sheet, created = CTMarksSheet.objects.get_or_create(
            department=dept,
            session=session,
            course=course,
            defaults={
                "examiner": request.user if request.user.role in (User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN) else None,
                "examiner_name": default_examiner,
                "exam_title": SEMESTER_EXAM_LABELS.get(course.semester_code, "B.Sc. (Engg.) Final Examination 2025"),
                "full_marks": default_full,
            },
        )
        if not created and request.user.role in (User.Role.CHAIRMAN, User.Role.TEACHER) and not request.user.is_superuser:
            my_name = (request.user.full_name or "").strip().lower()
            is_owner = bool(
                sheet.examiner_id == request.user.id
                or (my_name and sheet.examiner_name and (my_name in sheet.examiner_name.lower() or sheet.examiner_name.lower() in my_name))
            )
            if request.user.role == User.Role.CHAIRMAN and not is_owner:
                return Response({"detail": "Chairman only has access to their own CT marks sheets."}, status=status.HTTP_403_FORBIDDEN)
            if request.user.role == User.Role.TEACHER and not is_owner and sheet.status != CTMarksSheet.Status.PUBLISHED:
                return Response({"detail": "You cannot access another teacher's DRAFT CT marks sheet."}, status=status.HTTP_403_FORBIDDEN)
        _sync_sheet_entries_from_roster(sheet)
        return Response(CTMarksSheetSerializer(sheet).data)


class CTMarksOverviewView(APIView):
    """Student POV: returns published CT marks for the student's own session & student_id.
    Teacher/Admin POV: returns all Published & Draft CT sheets so teachers see what they published.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        if u.role in (User.Role.STUDENT, User.Role.ALUMNI):
            if not hasattr(u, "student_profile") or not u.student_profile.session:
                return Response({"role_scope": "STUDENT", "session_name": "", "items": []})
            sp = u.student_profile
            from django.db.models import Q
            sheets = (
                CTMarksSheet.objects.select_related("course", "session")
                .prefetch_related("entries")
                .filter(
                    Q(department=dept, session=sp.session) | Q(entries__student_id__iexact=sp.student_id),
                    status=CTMarksSheet.Status.PUBLISHED,
                )
                .distinct()
                .order_by("course__semester_code", "course__code")
            )
            items = []
            for s in sheets:
                mine = next((e for e in s.entries.all() if e.student_id.upper() == sp.student_id.upper()), None)
                if not mine and s.session_id != sp.session_id:
                    continue
                items.append({
                    "id": s.id,
                    "session_name": s.session.name,
                    "batch_label": s.session.batch_label,
                    "course_code": s.course.code,
                    "course_title": s.course.title,
                    "semester_code": s.course.semester_code,
                    "examiner_name": s.examiner_name,
                    "full_marks": s.full_marks,
                    "status": s.status,
                    "published_at": s.published_at,
                    "updated_at": s.updated_at,
                    "was_edited_after_publish": s.was_edited_after_publish,
                    "class_participation": float(mine.class_participation) if mine and mine.class_participation is not None else None,
                    "ct_hw_assignment": float(mine.ct_hw_assignment) if mine and mine.ct_hw_assignment is not None else None,
                    "total_marks": mine.total_marks if mine else None,
                    "remarks": mine.remarks if mine else "",
                })
            return Response({
                "role_scope": "STUDENT",
                "session_name": sp.session.name,
                "batch_label": sp.session.batch_label,
                "items": items,
            })

        # Teacher / Exam Controller / Chairman / Admin POV
        sheets = (
            CTMarksSheet.objects.select_related("course", "session")
            .prefetch_related("entries")
            .filter(department=dept)
            .order_by("-status", "-updated_at")
        )
        is_privileged = u.role in (User.Role.EXAM_CONTROLLER, User.Role.SUPER_ADMIN) or u.is_superuser
        my_name = (u.full_name or "").strip().lower()
        items = []
        for s in sheets:
            all_entries = list(s.entries.all())
            graded = sum(1 for e in all_entries if e.total_marks is not None)
            is_mine = bool(
                s.examiner_id == u.id
                or (my_name and s.examiner_name and (my_name in s.examiner_name.lower() or s.examiner_name.lower() in my_name))
            )
            # Chairman only sees their own CT marks & drafts (not other teachers')
            if u.role == User.Role.CHAIRMAN and not u.is_superuser and not is_mine:
                continue
            # Regular teachers never see other teachers' DRAFT sheets
            if u.role == User.Role.TEACHER and not u.is_superuser and not is_mine and s.status != CTMarksSheet.Status.PUBLISHED:
                continue
            items.append({
                "id": s.id,
                "session_name": s.session.name,
                "batch_label": s.session.batch_label,
                "course_code": s.course.code,
                "course_title": s.course.title,
                "semester_code": s.course.semester_code,
                "examiner_name": s.examiner_name,
                "full_marks": s.full_marks,
                "status": s.status,
                "published_at": s.published_at,
                "updated_at": s.updated_at,
                "was_edited_after_publish": s.was_edited_after_publish,
                "is_my_course": is_mine,
                "can_manage": is_mine or is_privileged,
                "graded_count": graded,
                "total_students": len(all_entries),
            })
        items.sort(key=lambda x: (0 if x["is_my_course"] else 1, x["semester_code"], x["course_code"]))
        return Response({"role_scope": "TEACHER", "items": items})


class CTMarksSaveView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.role not in (User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN):
            return Response({"detail": "Only teachers, Exam Controller, Chairman, or Admin can enter or publish CT marks."}, status=status.HTTP_403_FORBIDDEN)

        session_name = request.data.get("session", "2023-24")
        course_code = request.data.get("course", "CSE2205")
        action = request.data.get("action", "draft")  # draft | publish
        manual_register = bool(request.data.get("manual_register_forwarded", False))

        dept = request.user.department or Department.objects.filter(code="CSE").first()
        session = AcademicSession.objects.filter(name=session_name).first()
        course = Course.objects.filter(code__iexact=course_code).first()
        if not dept or not session or not course:
            return Response({"detail": "Invalid department, session, or course."}, status=status.HTTP_404_NOT_FOUND)

        sheet, created = CTMarksSheet.objects.get_or_create(department=dept, session=session, course=course)
        if not created and request.user.role in (User.Role.CHAIRMAN, User.Role.TEACHER) and not request.user.is_superuser:
            my_name = (request.user.full_name or "").strip().lower()
            is_owner = bool(
                sheet.examiner_id == request.user.id
                or (my_name and sheet.examiner_name and (my_name in sheet.examiner_name.lower() or sheet.examiner_name.lower() in my_name))
            )
            if (sheet.examiner_id or sheet.examiner_name) and not is_owner:
                return Response({"detail": "You can only edit or publish CT marks for your own courses."}, status=status.HTTP_403_FORBIDDEN)
        sheet.examiner = request.user
        sheet.examiner_name = request.data.get("examiner_name") or request.user.full_name
        sheet.exam_title = request.data.get("exam_title") or sheet.exam_title
        try:
            sheet.full_marks = int(request.data.get("full_marks") or 40)
        except (TypeError, ValueError):
            sheet.full_marks = 40
        sheet.manual_register_forwarded = manual_register

        was_already_published = sheet.status == CTMarksSheet.Status.PUBLISHED and sheet.published_at is not None
        if action == "publish":
            sheet.status = CTMarksSheet.Status.PUBLISHED
            if was_already_published:
                sheet.was_edited_after_publish = True
            else:
                sheet.published_at = timezone.now()
                sheet.was_edited_after_publish = False
        else:
            sheet.status = CTMarksSheet.Status.DRAFT
        sheet.save()

        try:
            start_yr = int(session.name.split("-")[0])
        except Exception:
            start_yr = 2023
        ct_cap = 20 if start_yr < 2022 else 30

        from decimal import Decimal
        entries_payload = request.data.get("entries", [])
        existing_map = {e.student_id: e for e in sheet.entries.all()}
        for idx, row in enumerate(entries_payload, start=1):
            sid = str(row.get("student_id", "")).strip()
            if not sid:
                continue
            cp_raw = row.get("class_participation")
            ct_raw = row.get("ct_hw_assignment")
            cp_val = None if cp_raw in (None, "") else Decimal(str(round(max(0.0, min(10.0, float(cp_raw))), 2)))
            ct_val = None if ct_raw in (None, "") else Decimal(str(round(max(0.0, min(float(ct_cap), float(ct_raw))), 2)))
            remarks = str(row.get("remarks", "")).strip()

            entry = existing_map.get(sid)
            if entry:
                entry.class_participation = cp_val
                entry.ct_hw_assignment = ct_val
                entry.remarks = remarks
                entry.save(update_fields=["class_participation", "ct_hw_assignment", "remarks"])
            else:
                CTMarkEntry.objects.create(
                    sheet=sheet,
                    student_id=sid,
                    student_name=str(row.get("student_name", sid)),
                    is_readmission=bool(row.get("is_readmission", False)),
                    display_order=idx,
                    class_participation=cp_val,
                    ct_hw_assignment=ct_val,
                    remarks=remarks,
                )

        if action == "publish":
            AuditLog.objects.create(
                actor=request.user,
                actor_role=request.user.role,
                department=dept,
                action="CT_MARKS_PUBLISHED",
                target=f"{course.code} ({session.name})",
                details={"examiner": sheet.examiner_name, "manual_register_forwarded": manual_register, "count": len(entries_payload)},
            )
            # Notify students in this session that CT marks are published
            session_students = User.objects.filter(
                role=User.Role.STUDENT,
                department=dept,
                student_profile__session=session,
                approval_status=User.ApprovalStatus.APPROVED,
            )
            notifs = [
                Notification(
                    recipient=st,
                    title=f"CT Marks Published: {course.code}",
                    message=f"{sheet.examiner_name} published CT marks for {course.code} — {course.title} ({session.name}).",
                    link="/marks",
                    category="CT_MARKS",
                )
                for st in session_students
            ]
            if manual_register:
                for reg_u in User.objects.filter(role=User.Role.DEPT_REGISTER, department=dept):
                    notifs.append(
                        Notification(
                            recipient=reg_u,
                            title=f"Manual Notice Draft: {course.code} CT Marks",
                            message=f"{sheet.examiner_name} published {course.code} ({session.name}) CT marks and requested notice board posting.",
                            link="/marks",
                            category="CT_MARKS",
                        )
                    )
            if notifs:
                Notification.objects.bulk_create(notifs)

        return Response(CTMarksSheetSerializer(sheet).data)


class CTMarksDeleteView(APIView):
    """Allows the course examiner Teacher (or Chairman / Exam Controller / Admin) to delete a CT Marks sheet."""
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, sheet_id: int):
        u = request.user
        sheet = CTMarksSheet.objects.select_related("course", "session", "department").filter(id=sheet_id).first()
        if not sheet:
            return Response({"detail": "CT Marks sheet not found."}, status=404)
        is_privileged = u.role in (User.Role.EXAM_CONTROLLER, User.Role.SUPER_ADMIN) or u.is_superuser
        my_name = (u.full_name or "").strip().lower()
        is_owner = bool(
            sheet.examiner_id == u.id
            or (my_name and sheet.examiner_name and (my_name in sheet.examiner_name.lower() or sheet.examiner_name.lower() in my_name))
        )
        if not (is_owner or is_privileged):
            return Response({"detail": "Only the course examiner, Exam Controller, or Admin can delete this CT Marks sheet."}, status=403)
        target_label = f"{sheet.course.code} ({sheet.session.name})"
        dept = sheet.department
        sheet.delete()
        AuditLog.objects.create(
            actor=u,
            actor_role=u.role,
            department=dept,
            action="CT_MARKS_DELETED",
            target=target_label,
            details={"deleted_by": u.full_name},
        )
        return Response({"status": "deleted", "id": sheet_id, "target": target_label})


class KnowledgeResourceListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from django.db.models import Q
        include_pending = request.query_params.get("pending") == "1"
        if include_pending:
            u = request.user
            if u.role in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) or u.is_superuser:
                qs = KnowledgeResource.objects.select_related("course").filter(is_verified=False)
            else:
                qs = KnowledgeResource.objects.select_related("course").filter(is_verified=False, submitted_by=u)
            return Response(KnowledgeResourceSerializer(qs, many=True).data)

        qs = KnowledgeResource.objects.select_related("course").filter(is_verified=True)
        sem = request.query_params.get("semester")
        rtype = request.query_params.get("type")
        q = request.query_params.get("q")
        if sem and sem != "ALL":
            qs = qs.filter(semester_code__iexact=sem)
        if rtype and rtype != "ALL":
            qs = qs.filter(resource_type__iexact=rtype)
        if q:
            import re as _re
            teacher_q = _re.sub(r"\b(sir|ma'?am|madam)\b", "", q, flags=_re.I).strip() or q
            qs = qs.filter(
                Q(course_code__icontains=q)
                | Q(title__icontains=q)
                | Q(teacher_name__icontains=q)
                | Q(teacher_name__icontains=teacher_q)
                | Q(contributor__icontains=q)
            )
        return Response(KnowledgeResourceSerializer(qs, many=True).data)

    def post(self, request):
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        course_code = str(request.data.get("course_code", "CSE")).strip().upper()
        course = Course.objects.filter(code__iexact=course_code).first()
        # Only Seminar Librarian, Chairman, or Admin can publish directly; others require Librarian approval
        auto_approve = request.user.role in (
            User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN
        ) or request.user.is_superuser
        item = KnowledgeResource.objects.create(
            department=dept,
            course=course,
            course_code=course.code if course else course_code,
            semester_code=request.data.get("semester_code") or (course.semester_code if course else "1Y1S"),
            title=str(request.data.get("title", "")).strip(),
            resource_type=request.data.get("resource_type") or KnowledgeResource.ResourceType.SENIOR_NOTE,
            teacher_name=str(request.data.get("teacher_name", "")).strip(),
            contributor=str(request.data.get("contributor") or request.user.full_name).strip(),
            batch_label=str(request.data.get("batch_label", "21st Batch (2023-24)")).strip(),
            external_url=str(request.data.get("external_url", "")).strip(),
            submitted_by=request.user,
            is_verified=auto_approve,
        )
        return Response(KnowledgeResourceSerializer(item).data, status=status.HTTP_201_CREATED)


class KnowledgeResourceActionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk: int):
        u = request.user
        if u.role not in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Seminar Librarian, Chairman, or Admin can approve Knowledge Hub contributions."}, status=403)
        item = KnowledgeResource.objects.filter(pk=pk).first()
        if not item:
            return Response({"detail": "Resource not found."}, status=404)
        action = request.data.get("action")
        if action == "approve":
            item.is_verified = True
            item.save()
            AuditLog.objects.create(
                actor=u, actor_role=u.role, department=item.department,
                action="KNOWLEDGE_APPROVED", target=f"{item.course_code}: {item.title}",
            )
            return Response(KnowledgeResourceSerializer(item).data)
        if action == "reject":
            title = item.title
            dept = item.department
            item.delete()
            AuditLog.objects.create(
                actor=u, actor_role=u.role, department=dept,
                action="KNOWLEDGE_REJECTED", target=title,
            )
            return Response({"status": "rejected", "id": pk})
        return Response({"detail": "Invalid action."}, status=400)


class KnowledgeResourceDownloadView(APIView):
    """Serves approved Knowledge Hub files with strict path-traversal protection and approval gating."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        import os
        from django.http import FileResponse, Http404
        item = KnowledgeResource.objects.filter(pk=pk).first()
        if not item or not item.archive_rel_path:
            raise Http404("Resource file not linked.")
        # Prevent BOLA/IDOR access to unapproved/pending uploads
        if not item.is_verified:
            u = request.user
            is_allowed = bool(
                u and u.is_authenticated and (
                    u.id == item.submitted_by_id
                    or u.role in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN)
                    or u.is_superuser
                )
            )
            if not is_allowed:
                return Response({"detail": "This resource is pending Librarian approval."}, status=403)
        base = os.path.normpath(r"D:\University Years")
        full = os.path.normpath(os.path.join(base, item.archive_rel_path))
        if not is_safe_subpath(base, full) or not os.path.isfile(full):
            return Response(
                {"detail": "Local archive file not found on this machine (D:\\University Years)."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return FileResponse(open(full, "rb"), as_attachment=False, filename=os.path.basename(full))


def _classify_zip_folders(zip_path: str, year_label: str) -> list[dict]:
    """Inspect a 2-3GB ZIP file's directory tree without extracting it to RAM,
    and AI-classify each folder into official MBSTU CSE Course + Resource Type.
    """
    import re
    import zipfile
    from collections import defaultdict

    all_courses = list(Course.objects.all())
    code_map = {c.code.upper(): c for c in all_courses}

    KEYWORD_ALIASES = {
        "ooad": "CSE2205", "object oriented analysis": "CSE2205", "ooda": "CSE2205",
        "algorithm": "CSE2201", "algo": "CSE2201",
        "dbms": "CSE2203", "database": "CSE2203",
        "microprocessor": "CSE2207", "interfacing": "CSE2207", "assembly": "CSE2208",
        "data communication": "CSE2209", "dce": "CSE2209",
        "fourier": "CSE2211", "laplace": "CSE2211",
        "operating system": "CSE3101", "os": "CSE3101",
        "numerical": "CSE3103", "cbnm": "CSE3103",
        "software engineering": "CSE3105", "swe": "CSE3105",
        "multimedia": "CSE3107", "mwe": "CSE3107",
        "java": "CSE3114", "mobile": "CSE3114",
        "compiler": "CSE3201",
        "network": "CSE3203",
        "graphics": "CSE3205",
        "hci": "CSE3207", "human computer": "CSE3207",
        "robotics": "CSE3211",
        "oop": "CSE2101", "object oriented programming": "CSE2101",
        "data structure": "CSE2103", "dsa": "CSE2103",
        "architecture": "CSE2105", "coa": "CSE2105",
        "linear algebra": "CSE2107", "matrix": "CSE2107",
        "accounting": "CSE2111", "fma": "CSE2111",
        "discrete": "CSE1105", "circuit": "CSE1103", "calculus": "CSE1107",
        "chemistry": "CSE1109", "english": "CSE1111", "physics": "CSE1207",
        "statistics": "CSE1209", "structured programming": "CSE1203",
        "digital electronics": "CSE1205", "electronic devices": "CSE1201",
    }

    folder_counts: dict[str, int] = defaultdict(int)
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            parts = [p for p in info.filename.split("/") if p and not p.startswith("__MACOSX")]
            if not parts:
                continue
            folder = "/".join(parts[:-1]) if len(parts) > 1 else "(Root Files)"
            folder_counts[folder] += 1

    year_default_sem = {"1st Year": "1Y1S", "2nd Year": "2Y1S", "3rd Year": "3Y1S"}.get(year_label, "2Y2S")
    results = []
    for folder, count in sorted(folder_counts.items()):
        low = folder.lower()
        matched_course = None
        m = re.search(r"\b(cse)\s*[-_]?\s*(\d{4})\b", low)
        if m:
            matched_course = code_map.get(f"CSE{m.group(2)}")
        if not matched_course:
            for alias, code in KEYWORD_ALIASES.items():
                if alias in low:
                    matched_course = code_map.get(code)
                    if matched_course:
                        break
        if not matched_course:
            for c in all_courses:
                if c.title.lower() in low:
                    matched_course = c
                    break

        if any(k in low for k in ("pyq", "previous", "question", "final")):
            rtype = KnowledgeResource.ResourceType.PYQ
        elif any(k in low for k in ("ct", "quiz", "class test")):
            rtype = KnowledgeResource.ResourceType.CT_QUESTIONS
        elif any(k in low for k in ("slide", "lecture", "ppt")):
            rtype = KnowledgeResource.ResourceType.SLIDES
        elif any(k in low for k in ("book", "textbook")):
            rtype = KnowledgeResource.ResourceType.BOOK
        elif any(k in low for k in ("lab", "project", "sessional")):
            rtype = KnowledgeResource.ResourceType.LAB
        elif any(k in low for k in ("cover", "template", "routine")):
            rtype = KnowledgeResource.ResourceType.TEMPLATE
        else:
            rtype = KnowledgeResource.ResourceType.SENIOR_NOTE

        results.append({
            "folder_path": folder,
            "file_count": count,
            "course_code": matched_course.code if matched_course else "CSE",
            "semester_code": matched_course.semester_code if matched_course else year_default_sem,
            "resource_type": rtype,
            "confidence": "High" if matched_course else "Needs Review",
        })
    return results


class KnowledgeZipUploadView(APIView):
    """Chunked ZIP uploader (supports 2-3GB files) + automatic AI folder classification."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        is_lib = u.role in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) or u.is_superuser
        qs = SeniorZipBundle.objects.select_related("uploader").filter(department=dept)
        if not is_lib:
            from django.db.models import Q
            qs = qs.filter(Q(status=SeniorZipBundle.Status.PUBLISHED) | Q(uploader=u))
        return Response(SeniorZipBundleSerializer(qs, many=True).data)

    def post(self, request):
        import os
        import uuid
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        raw_uid = (request.data.get("upload_id") or "").strip()
        upload_id = sanitize_upload_id(raw_uid) if raw_uid else uuid.uuid4().hex
        if not upload_id:
            return Response({"detail": "Invalid upload identifier."}, status=400)
        chunk_index = int(request.data.get("chunk_index", 0))
        total_chunks = int(request.data.get("total_chunks", 1))
        file_name = os.path.basename(str(request.data.get("file_name") or "senior_bundle.zip"))
        if not file_name.lower().endswith(".zip"):
            return Response({"detail": "Only .zip archives are allowed."}, status=400)
        title = (request.data.get("title") or file_name.rsplit(".", 1)[0]).strip()
        year_label = (request.data.get("year_label") or "2nd Year").strip()
        chunk_file = request.FILES.get("chunk")
        if not chunk_file:
            return Response({"detail": "Missing ZIP file chunk."}, status=400)

        zip_dir = os.path.join(str(settings.MEDIA_ROOT), "knowledge_zips")
        os.makedirs(zip_dir, exist_ok=True)
        dest_path = os.path.join(zip_dir, f"{upload_id}_{file_name}")
        if not is_safe_subpath(zip_dir, dest_path):
            return Response({"detail": "Unsafe file path rejected."}, status=400)

        mode = "wb" if chunk_index == 0 else "ab"
        with open(dest_path, mode) as out:
            for part in chunk_file.chunks():
                out.write(part)

        if chunk_index + 1 < total_chunks:
            return Response({"status": "chunk_received", "upload_id": upload_id, "chunk_index": chunk_index})

        # Final chunk received — validate ZIP magic header & block Zip-Slip before classifying!
        ok_zip, zip_err = validate_zip_archive_safe(dest_path)
        if not ok_zip:
            try:
                os.remove(dest_path)
            except OSError:
                pass
            return Response({"detail": zip_err}, status=400)

        file_size = os.path.getsize(dest_path)
        try:
            classification = _classify_zip_folders(dest_path, year_label)
        except Exception as exc:
            try:
                os.remove(dest_path)
            except OSError:
                pass
            return Response({"detail": f"Invalid ZIP archive: {exc}"}, status=400)

        bundle = SeniorZipBundle.objects.create(
            department=dept,
            uploader=u,
            title=title,
            year_label=year_label,
            file_name=file_name,
            file_path=dest_path,
            file_size_bytes=file_size,
            ai_classification=classification,
            status=SeniorZipBundle.Status.AWAITING_UPLOADER,
        )
        return Response(
            {
                "status": "classified",
                "message": "AI has organized your ZIP folders into Knowledge Hub sections. Please verify the mapping below (AI can make mistakes) before sending to the Seminar Librarian.",
                "bundle": SeniorZipBundleSerializer(bundle).data,
            },
            status=201,
        )


class KnowledgeZipActionView(APIView):
    """Stage 1: Uploader confirms/edits AI folder mapping -> Stage 2: Seminar Librarian approves & publishes."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, bundle_id: int):
        u = request.user
        bundle = SeniorZipBundle.objects.select_related("uploader", "department").filter(id=bundle_id).first()
        if not bundle:
            return Response({"detail": "ZIP bundle not found."}, status=404)

        action = request.data.get("action")
        if action == "confirm_by_uploader":
            if bundle.uploader_id != u.id and u.role != User.Role.SUPER_ADMIN:
                return Response({"detail": "Only the uploader can confirm AI classification."}, status=403)
            if "ai_classification" in request.data and isinstance(request.data["ai_classification"], list):
                bundle.ai_classification = request.data["ai_classification"]
            bundle.status = SeniorZipBundle.Status.PENDING_LIBRARIAN
            bundle.save()
            return Response({
                "status": "ok",
                "message": "Confirmed! Sent to the Seminar Librarian for final approval.",
                "bundle": SeniorZipBundleSerializer(bundle).data,
            })

        is_lib = u.role in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) or u.is_superuser
        if not is_lib:
            return Response({"detail": "Only Seminar Librarian, Chairman, or Admin can approve ZIP uploads."}, status=403)

        if action == "approve_by_librarian":
            bundle.status = SeniorZipBundle.Status.PUBLISHED
            bundle.save()
            batch_lbl = (
                bundle.uploader.student_profile.session.batch_label
                if hasattr(bundle.uploader, "student_profile") and bundle.uploader.student_profile.session
                else "Senior Contributor"
            )
            for item in bundle.ai_classification:
                c_code = str(item.get("course_code", "CSE")).upper()
                c_obj = Course.objects.filter(code=c_code).first()
                KnowledgeResource.objects.create(
                    department=bundle.department,
                    course=c_obj,
                    course_code=c_obj.code if c_obj else c_code,
                    semester_code=item.get("semester_code") or (c_obj.semester_code if c_obj else "2Y2S"),
                    title=f"{bundle.title} — {item.get('folder_path', 'Folder')} ({item.get('file_count', 1)} files)",
                    resource_type=item.get("resource_type") or KnowledgeResource.ResourceType.SENIOR_NOTE,
                    teacher_name="Verified Senior Bundle",
                    contributor=bundle.uploader.full_name,
                    batch_label=batch_lbl,
                    submitted_by=bundle.uploader,
                    zip_bundle=bundle,
                    is_verified=True,
                )
            AuditLog.objects.create(
                actor=u, actor_role=u.role, department=bundle.department,
                action="KNOWLEDGE_ZIP_APPROVED", target=bundle.title,
            )
            return Response({
                "status": "ok",
                "message": f"Approved & published {len(bundle.ai_classification)} classified sections from '{bundle.title}'!",
                "bundle": SeniorZipBundleSerializer(bundle).data,
            })

        if action == "reject":
            bundle.status = SeniorZipBundle.Status.REJECTED
            bundle.save()
            return Response({"status": "rejected", "bundle": SeniorZipBundleSerializer(bundle).data})

        return Response({"detail": "Invalid action."}, status=400)


class KnowledgeZipDownloadView(APIView):
    """Download the complete ZIP bundle uploaded by a senior (strictly verified & path-contained)."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, bundle_id: int):
        import os
        from django.http import FileResponse, Http404
        bundle = SeniorZipBundle.objects.filter(id=bundle_id).first()
        zip_dir = os.path.join(str(settings.MEDIA_ROOT), "knowledge_zips")
        if not bundle or not bundle.file_path or not is_safe_subpath(zip_dir, bundle.file_path) or not os.path.isfile(bundle.file_path):
            raise Http404("ZIP bundle file not found.")
        if bundle.status != SeniorZipBundle.Status.PUBLISHED:
            u = request.user
            is_allowed = bool(
                u and u.is_authenticated and (
                    u.id == bundle.uploader_id
                    or u.role in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN)
                    or u.is_superuser
                )
            )
            if not is_allowed:
                return Response({"detail": "ZIP bundle is not published yet."}, status=403)
        return FileResponse(open(bundle.file_path, "rb"), as_attachment=True, filename=os.path.basename(bundle.file_name))


class UploaderProfileDetailView(APIView):
    """Returns uploader profile details (photo, ID, session, department, contacts) when clicking their name."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, user_id: int):
        target = User.objects.select_related("department").filter(id=user_id).first()
        if not target:
            return Response({"detail": "Uploader profile not found."}, status=404)
        sp = getattr(target, "student_profile", None)
        contrib_count = KnowledgeResource.objects.filter(submitted_by=target, is_verified=True).count()
        zip_count = SeniorZipBundle.objects.filter(uploader=target, status=SeniorZipBundle.Status.PUBLISHED).count()
        return Response({
            "id": target.id,
            "full_name": target.full_name,
            "username": target.username,
            "student_id": sp.student_id if sp else target.username,
            "role_display": target.get_role_display(),
            "department_name": target.department.name if target.department else "Computer Science and Engineering",
            "session_name": sp.session.name if sp and sp.session else "N/A",
            "batch_label": sp.session.batch_label if sp and sp.session else "",
            "email": target.email,
            "phone": target.phone or "Not provided",
            "photo_data": target.photo_data,
            "verified_contributions": contrib_count,
            "verified_zip_bundles": zip_count,
        })


TEACHER_ROLES = (User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN)
STUDENT_ROLES = (User.Role.STUDENT, User.Role.ALUMNI)


def _is_teacher_on_leave(teacher: User) -> bool:
    """Return True if the teacher is marked on_leave in the FacultyMember roster."""
    if not teacher:
        return False
    from django.db.models import Q
    q = Q()
    if teacher.email:
        q |= Q(email__iexact=teacher.email)
    if teacher.full_name:
        q |= Q(full_name__iexact=teacher.full_name)
    if not q:
        return False
    return FacultyMember.objects.filter(q, on_leave=True).exists()


class ConsultationView(APIView):
    """Strictly between Student/Alumni and Teachers (excluding On-Leave faculty): Student books slot -> Teacher approves/rejects."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u = request.user
        if u.role not in (*TEACHER_ROLES, *STUDENT_ROLES, User.Role.SUPER_ADMIN):
            return Response({"detail": "Consultations are only available for Students, Alumni, and Teachers."}, status=403)
        slots = ConsultationSlot.objects.select_related("teacher").prefetch_related("bookings__requester").filter(is_active=True)
        # Exclude faculty members currently marked On Leave
        on_leave_qs = FacultyMember.objects.filter(on_leave=True)
        leave_emails = {e.lower() for e in on_leave_qs.values_list("email", flat=True) if e}
        leave_names = {n.strip().lower() for n in on_leave_qs.values_list("full_name", flat=True) if n}
        if u.role in TEACHER_ROLES:
            from django.db.models import Q
            slots = slots.filter(Q(teacher=u) | Q(teacher__full_name__iexact=u.full_name))
        visible_slots = [
            s for s in slots
            if (s.teacher.email or "").lower() not in leave_emails
            and (s.teacher.full_name or "").strip().lower() not in leave_names
        ]
        if u.role in STUDENT_ROLES:
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").filter(requester=u)
        elif u.role in TEACHER_ROLES:
            from django.db.models import Q
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").filter(
                Q(slot__teacher=u) | Q(slot__teacher__full_name__iexact=u.full_name)
            )
        else:
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").all()

        slots_payload = ConsultationSlotSerializer(visible_slots, many=True, context={"request": request}).data
        my_project_allocations = []
        supervised_projects = []

        if u.role in STUDENT_ROLES and hasattr(u, "student_profile"):
            sp = u.student_profile
            sem_code = sp.current_semester or (sp.session.current_semester_code if sp.session else "") or "3Y1S"
            allocs = ProjectAllocation.objects.select_related("session", "supervisor").filter(
                student_id__iexact=sp.student_id
            )
            sup_names_lower = set()
            for a in allocs:
                sup_names_lower.add((a.supervisor_name or "").strip().lower())
                my_project_allocations.append({
                    "id": a.id,
                    "course_code": a.course_code,
                    "course_title": a.course_title,
                    "semester_code": a.semester_code,
                    "session_name": a.session.name,
                    "supervisor_name": a.supervisor_name,
                    "project_note": a.project_note,
                })
            # Find teachers teaching this student's current semester courses
            from django.db.models import Q
            rooms = Classroom.objects.filter(
                Q(session=sp.session) | Q(semester_code__iexact=sem_code),
                is_active=True,
            )
            teacher_courses: dict[str, list[str]] = {}
            for r in rooms:
                tn = (r.teacher_name or "").strip().lower()
                if tn:
                    teacher_courses.setdefault(tn, [])
                    if r.course_code not in teacher_courses[tn]:
                        teacher_courses[tn].append(r.course_code)

            for sd in slots_payload:
                tn = (sd.get("teacher_name") or "").strip().lower()
                linked = list(teacher_courses.get(tn, []))
                is_sup = tn in sup_names_lower
                sd["is_my_project_supervisor"] = is_sup
                sd["is_my_course_teacher"] = bool(linked)
                sd["linked_courses"] = linked
            # Sort: Project Supervisor first, then Current Semester Teachers, then others
            slots_payload.sort(
                key=lambda x: (
                    0 if x.get("is_my_project_supervisor") else 1,
                    0 if x.get("is_my_course_teacher") else 1,
                    x.get("teacher_name", ""),
                )
            )
        elif u.role in (*TEACHER_ROLES, User.Role.SUPER_ADMIN):
            from django.db.models import Q
            pqs = ProjectAllocation.objects.select_related("session", "supervisor").all()
            if u.role != User.Role.SUPER_ADMIN and not u.is_superuser:
                pqs = pqs.filter(Q(supervisor=u) | Q(supervisor_name__iexact=u.full_name))
            for a in pqs:
                supervised_projects.append({
                    "id": a.id,
                    "student_id": a.student_id,
                    "student_name": a.student_name,
                    "session_name": a.session.name,
                    "batch_label": a.session.batch_label,
                    "semester_code": a.semester_code,
                    "course_code": a.course_code,
                    "course_title": a.course_title,
                    "supervisor_name": a.supervisor_name,
                    "project_note": a.project_note,
                })

        return Response({
            "slots": slots_payload,
            "bookings": ConsultationBookingSerializer(bookings, many=True).data,
            "my_project_allocations": my_project_allocations,
            "supervised_projects": supervised_projects,
        })

    def post(self, request):
        u = request.user
        action = request.data.get("action", "book")

        if action == "book":
            if u.role not in STUDENT_ROLES:
                return Response({"detail": "Only Students and Alumni can book consultation slots."}, status=403)
            slot = ConsultationSlot.objects.select_related("teacher").filter(id=request.data.get("slot_id"), is_active=True).first()
            if not slot:
                return Response({"detail": "Consultation slot not found."}, status=404)
            if _is_teacher_on_leave(slot.teacher):
                return Response({"detail": "This faculty member is currently on leave and unavailable for consultation."}, status=400)
            topic = (request.data.get("topic") or "").strip()
            booking = ConsultationBooking.objects.create(slot=slot, requester=u, topic=topic)
            return Response(ConsultationBookingSerializer(booking).data, status=201)

        if action == "cancel_slot":
            if u.role not in (*TEACHER_ROLES, User.Role.SUPER_ADMIN):
                return Response({"detail": "Only Teachers can cancel consultation slots."}, status=403)
            slot = (
                ConsultationSlot.objects.select_related("teacher")
                .prefetch_related("bookings__requester")
                .filter(id=request.data.get("slot_id"))
                .first()
            )
            if not slot:
                return Response({"detail": "Consultation slot not found."}, status=404)
            if not slot.is_active:
                return Response({"detail": "This consultation slot is already canceled."}, status=400)
            same_teacher = (
                slot.teacher_id == u.id
                or slot.teacher.full_name.strip().lower() == (u.full_name or "").strip().lower()
            )
            if u.role != User.Role.SUPER_ADMIN and not same_teacher:
                return Response({"detail": "You can only cancel your own consultation slots."}, status=403)
            live_bookings = [
                b for b in slot.bookings.all()
                if b.status in (ConsultationBooking.Status.PENDING, ConsultationBooking.Status.APPROVED)
            ]
            for booking in live_bookings:
                booking.status = ConsultationBooking.Status.CANCELLED
                booking.save(update_fields=["status"])
            slot.is_active = False
            slot.cancelled_at = timezone.now()
            slot.save(update_fields=["is_active", "cancelled_at"])
            return Response({
                "status": "cancelled",
                "id": slot.id,
                "notified_count": len(live_bookings),
            })

        if action == "add_slot":
            if u.role not in TEACHER_ROLES:
                return Response({"detail": "Only Teachers can add consultation slots."}, status=403)
            if _is_teacher_on_leave(u):
                return Response({"detail": "Faculty members currently on leave cannot open consultation slots."}, status=400)
            dept = u.department or Department.objects.filter(code="CSE").first()
            slot = ConsultationSlot.objects.create(
                department=dept,
                teacher=u,
                day_of_week=(request.data.get("day_of_week") or "Sunday").strip(),
                time_range=(request.data.get("time_range") or "2:00 PM - 3:30 PM").strip(),
                room=(request.data.get("room") or "CSE Dept.").strip(),
            )
            return Response(ConsultationSlotSerializer(slot).data, status=201)

        return Response({"detail": "Invalid action."}, status=400)


class ConsultationBookingActionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, booking_id: int):
        u = request.user
        booking = ConsultationBooking.objects.select_related("slot").filter(id=booking_id).first()
        if not booking:
            return Response({"detail": "Booking not found."}, status=404)

        action = request.data.get("action")
        if action == "cancel":
            if booking.requester_id != u.id and u.role != User.Role.SUPER_ADMIN:
                return Response({"detail": "You can only cancel your own booking request."}, status=403)
            if booking.status != ConsultationBooking.Status.PENDING:
                return Response({"detail": "Cannot cancel after the teacher has already reviewed this request."}, status=400)
            booking.delete()
            return Response({"status": "cancelled", "id": booking_id})

        if u.role not in (*TEACHER_ROLES, User.Role.SUPER_ADMIN):
            return Response({"detail": "Only Teachers can approve or reject consultation requests."}, status=403)
        same_teacher = (
            booking.slot.teacher_id == u.id
            or booking.slot.teacher.full_name.strip().lower() == u.full_name.strip().lower()
        )
        if u.role != User.Role.SUPER_ADMIN and not same_teacher:
            return Response({"detail": "You can only review bookings for your own slots."}, status=403)
        if action == "approve":
            booking.status = ConsultationBooking.Status.APPROVED
        elif action == "reject":
            booking.status = ConsultationBooking.Status.REJECTED
        else:
            return Response({"detail": "Invalid action."}, status=400)
        booking.save()
        Notification.objects.create(
            recipient=booking.requester,
            title=f"Consultation {booking.status.title()}",
            message=f"{booking.slot.teacher.full_name} {booking.status.lower()} your {booking.slot.day_of_week} ({booking.slot.time_range}) consultation slot.",
            link="/consultations",
            category="CONSULTATION",
        )
        return Response(ConsultationBookingSerializer(booking).data)


class ConsultationSlotDeleteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, slot_id: int):
        u = request.user
        slot = ConsultationSlot.objects.select_related("teacher").prefetch_related("bookings__requester").filter(id=slot_id).first()
        if not slot:
            return Response({"detail": "Slot not found."}, status=404)
        same_teacher = slot.teacher_id == u.id or slot.teacher.full_name.strip().lower() == u.full_name.strip().lower()
        if u.role != User.Role.SUPER_ADMIN and not same_teacher:
            return Response({"detail": "You can only cancel your own consultation slots."}, status=403)

        # Notify any student/alumni who had booked this slot before cancelling it
        active_bookings = list(slot.bookings.exclude(status=ConsultationBooking.Status.REJECTED))
        notified_ids: set[int] = set()
        notifs = []
        for bk in active_bookings:
            if bk.requester_id not in notified_ids:
                notified_ids.add(bk.requester_id)
                notifs.append(
                    Notification(
                        recipient=bk.requester,
                        title="Consultation Slot Cancelled by Teacher",
                        message=(
                            f"{slot.teacher.full_name} has cancelled the consultation slot on "
                            f"{slot.day_of_week} ({slot.time_range}, {slot.room}) that you booked."
                        ),
                        link="/consultations",
                        category="CONSULTATION",
                    )
                )
        if notifs:
            Notification.objects.bulk_create(notifs)

        slot.delete()
        return Response({
            "status": "cancelled",
            "id": slot_id,
            "notified_students": len(notifs),
            "message": (
                f"Consultation slot cancelled and {len(notifs)} booked student(s) have been notified."
                if notifs
                else "Consultation slot cancelled."
            ),
        })


class LibraryBookListCreateView(APIView):
    """Official CSE Seminar Library Book Catalog (seeded from 1st-3rd Year CSE Syllabus PDFs)."""
    permission_classes = [permissions.IsAuthenticated]

    def _serialize(self, b: LibraryBook) -> dict:
        return {
            "id": b.id,
            "title": b.title,
            "author": b.author,
            "edition": b.edition,
            "publisher": b.publisher,
            "year": b.year,
            "course_codes": b.course_codes,
            "semester_code": b.semester_code,
            "total_copies": b.total_copies,
            "available_copies": b.available_copies,
            "shelf_location": b.shelf_location,
        }

    def get(self, request):
        from django.db.models import Q
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        if dept and not LibraryBook.objects.filter(department=dept).exists():
            seed_syllabus_library_books(dept)
        qs = LibraryBook.objects.filter(department=dept)
        sem = (request.query_params.get("semester") or "").strip()
        if sem and sem.upper() != "ALL":
            qs = qs.filter(semester_code__iexact=sem)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(author__icontains=q)
                | Q(course_codes__icontains=q)
                | Q(publisher__icontains=q)
            )
        return Response([self._serialize(b) for b in qs])

    def post(self, request):
        u = request.user
        if u.role not in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Seminar Librarian, Chairman, or Admin can add books."}, status=403)
        title = (request.data.get("title") or "").strip()
        if not title:
            return Response({"detail": "Book title is required."}, status=400)
        dept = u.department or Department.objects.filter(code="CSE").first()
        total = int(request.data.get("total_copies") or 3)
        avail = int(request.data.get("available_copies") or total)
        book = LibraryBook.objects.create(
            department=dept,
            title=title,
            author=(request.data.get("author") or "").strip(),
            edition=(request.data.get("edition") or "").strip(),
            publisher=(request.data.get("publisher") or "").strip(),
            year=(request.data.get("year") or "").strip(),
            course_codes=(request.data.get("course_codes") or "").strip(),
            semester_code=(request.data.get("semester_code") or "1Y1S").strip(),
            total_copies=max(1, total),
            available_copies=max(0, min(avail, total)),
            shelf_location=(request.data.get("shelf_location") or "CSE Seminar Room").strip(),
        )
        return Response(self._serialize(book), status=201)


class LibraryBookRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _serialize(self, req_obj: LibraryBookRequest, user_id: int) -> dict:
        upvotes_qs = req_obj.upvotes.all()
        return {
            "id": req_obj.id,
            "title": req_obj.title,
            "requested_by": req_obj.requested_by.full_name if req_obj.requested_by else "Student",
            "votes": req_obj.base_votes + upvotes_qs.count(),
            "has_upvoted": any(uv.user_id == user_id for uv in upvotes_qs),
            "status": req_obj.status,
            "available_note": req_obj.available_note,
            "created_at": req_obj.created_at,
        }

    def get(self, request):
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        qs = LibraryBookRequest.objects.select_related("requested_by").prefetch_related("upvotes").filter(department=dept)
        return Response([self._serialize(r, request.user.id) for r in qs])

    def post(self, request):
        title = (request.data.get("title") or "").strip()
        if not title:
            return Response({"detail": "Book title is required."}, status=400)
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        req_obj = LibraryBookRequest.objects.create(department=dept, title=title, requested_by=request.user, base_votes=0)
        LibraryBookUpvote.objects.create(book_request=req_obj, user=request.user)
        # Notify Seminar Librarian about the new book request
        librarians = User.objects.filter(
            department=dept, role=User.Role.SEMINAR_LIBRARIAN, approval_status=User.ApprovalStatus.APPROVED
        ).exclude(id=request.user.id)
        Notification.objects.bulk_create([
            Notification(
                recipient=lib,
                title=f"New Book Request: {title}",
                message=f"{request.user.full_name} requested \"{title}\" for the CSE Seminar Library.",
                link="/library",
                category="LIBRARY",
            )
            for lib in librarians
        ])
        return Response(self._serialize(req_obj, request.user.id), status=201)


class LibraryBookUpvoteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, req_id: int):
        req_obj = LibraryBookRequest.objects.prefetch_related("upvotes").filter(id=req_id).first()
        if not req_obj:
            return Response({"detail": "Book request not found."}, status=404)
        _, created = LibraryBookUpvote.objects.get_or_create(book_request=req_obj, user=request.user)
        if not created:
            return Response(
                {"detail": "You have already upvoted this book request with your ID."},
                status=400,
            )
        return Response({
            "id": req_obj.id,
            "votes": req_obj.base_votes + req_obj.upvotes.count(),
            "has_upvoted": True,
        })


class LibraryBookRequestAvailableView(APIView):
    """Seminar Librarian marks a requested book as AVAILABLE -> adds to catalog & notifies ALL upvoters + requester."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, req_id: int):
        u = request.user
        if u.role not in (User.Role.SEMINAR_LIBRARIAN, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Seminar Librarian, Chairman, or Admin can mark books available."}, status=403)
        req_obj = LibraryBookRequest.objects.select_related("department", "requested_by").prefetch_related("upvotes__user").filter(id=req_id).first()
        if not req_obj:
            return Response({"detail": "Book request not found."}, status=404)

        note = (request.data.get("available_note") or "Now available to borrow from CSE Seminar Library.").strip()
        copies = max(1, int(request.data.get("copies") or 3))
        author = (request.data.get("author") or "").strip()
        shelf = (request.data.get("shelf_location") or "New Arrivals Shelf").strip()

        req_obj.status = LibraryBookRequest.Status.AVAILABLE
        req_obj.available_note = note
        req_obj.save(update_fields=["status", "available_note"])

        # Add or increment in Live Book Inventory
        book, created = LibraryBook.objects.get_or_create(
            department=req_obj.department,
            title=req_obj.title,
            defaults={
                "author": author or "Reference Book",
                "course_codes": "Requested",
                "semester_code": "1Y1S",
                "total_copies": copies,
                "available_copies": copies,
                "shelf_location": shelf,
            },
        )
        if not created:
            book.total_copies += copies
            book.available_copies += copies
            book.save(update_fields=["total_copies", "available_copies"])

        # Notify EVERY user who upvoted this book request + original requester (deduplicated)
        target_users: dict[int, User] = {}
        for uv in req_obj.upvotes.all():
            if uv.user_id != u.id:
                target_users[uv.user_id] = uv.user
        if req_obj.requested_by and req_obj.requested_by_id != u.id:
            target_users[req_obj.requested_by_id] = req_obj.requested_by

        notifs = [
            Notification(
                recipient=rec,
                title=f"Book Available in Seminar Library: {req_obj.title}",
                message=f"Good news! \"{req_obj.title}\" ({copies} copies, {shelf}) is now available. {note}",
                link="/library",
                category="LIBRARY",
            )
            for rec in target_users.values()
        ]
        if notifs:
            Notification.objects.bulk_create(notifs)

        return Response({
            "id": req_obj.id,
            "status": req_obj.status,
            "available_note": req_obj.available_note,
            "notified_count": len(notifs),
            "book_id": book.id,
            "message": f"Marked \"{req_obj.title}\" as Available and notified {len(notifs)} upvoter(s)!",
        })


class PhysicalMarksheetNoticeView(APIView):
    """ID-based Physical Marksheet Collection Notices posted by CSE Seminar Librarian.
    - Strictly tied to exact Student IDs (Regular + cross-session Backlog candidates who sat for that exam).
    - Students ONLY see notices where their own Student ID appears.
    """
    permission_classes = [permissions.IsAuthenticated]

    def _serialize(self, n: PhysicalMarksheetNotice, include_ids: bool = False) -> dict:
        data = {
            "id": n.id,
            "exam_title": n.exam_title,
            "semester_code": n.semester_code,
            "message": n.message,
            "total_listed_ids": len(n.target_student_ids or []),
            "posted_by_name": n.posted_by_name,
            "created_at": n.created_at,
        }
        if include_ids:
            data["target_student_ids"] = n.target_student_ids or []
        return data

    def get(self, request):
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        is_staff_view = u.role in (
            User.Role.SEMINAR_LIBRARIAN,
            User.Role.CHAIRMAN,
            User.Role.SUPER_ADMIN,
            User.Role.DEPT_REGISTER,
            User.Role.EXAM_CONTROLLER,
        ) or u.is_superuser

        qs = PhysicalMarksheetNotice.objects.filter(department=dept)
        if is_staff_view:
            notices = [self._serialize(n, include_ids=True) for n in qs]
            # Build selectable published exams with their EXACT Regular + cross-session Backlog Student IDs
            exam_groups: dict[tuple[str, str], list[str]] = {}
            for rec in PublishedResultRecord.objects.filter(department=dept).order_by("base_semester_code", "student_id"):
                key = (rec.exam_title, rec.base_semester_code)
                exam_groups.setdefault(key, [])
                sid = rec.student_id.strip().upper()
                if sid and sid not in exam_groups[key]:
                    exam_groups[key].append(sid)
            available_exams = [
                {
                    "exam_title": title,
                    "semester_code": sem,
                    "student_ids": sids,
                    "count": len(sids),
                }
                for (title, sem), sids in exam_groups.items()
            ]
            return Response({"notices": notices, "available_exams": available_exams})

        # Student / Alumni: strictly filter to notices containing their OWN student_id
        my_id = ""
        if hasattr(u, "student_profile") and u.student_profile.student_id:
            my_id = u.student_profile.student_id.strip().upper()
        matched = []
        if my_id:
            for n in qs:
                id_set = {str(x).strip().upper() for x in (n.target_student_ids or [])}
                if my_id in id_set:
                    matched.append(self._serialize(n, include_ids=False))
        return Response({"notices": matched, "available_exams": []})

    def post(self, request):
        import re
        u = request.user
        allowed = (
            User.Role.SEMINAR_LIBRARIAN,
            User.Role.CHAIRMAN,
            User.Role.SUPER_ADMIN,
            User.Role.DEPT_REGISTER,
        )
        if u.role not in allowed and not u.is_superuser:
            return Response({"detail": "Only Seminar Librarian, Register, Chairman, or Admin can post physical marksheet notices."}, status=403)

        exam_title = (request.data.get("exam_title") or "").strip()
        if not exam_title:
            return Response({"detail": "Exam title is required."}, status=400)
        semester_code = (request.data.get("semester_code") or "").strip()
        message = (request.data.get("message") or "Original physical marksheet is ready for collection at CSE Seminar Library. Please bring your Student ID Card.").strip()

        raw_ids = request.data.get("student_ids")
        if isinstance(raw_ids, list):
            tokens = [str(x).strip().upper() for x in raw_ids if str(x).strip()]
        elif isinstance(raw_ids, str):
            tokens = [t.strip().upper() for t in re.split(r"[\s,;]+", raw_ids) if t.strip()]
        else:
            tokens = []

        # Deduplicate preserving order
        clean_ids = list(dict.fromkeys(tokens))
        if not clean_ids:
            return Response({"detail": "At least one Student ID is required (select a published exam or enter IDs)."}, status=400)

        dept = u.department or Department.objects.filter(code="CSE").first()
        notice = PhysicalMarksheetNotice.objects.create(
            department=dept,
            exam_title=exam_title,
            semester_code=semester_code,
            message=message,
            target_student_ids=clean_ids,
            posted_by=u,
            posted_by_name=u.full_name,
        )

        # Strictly ID-based notification (matches Regular + cross-session Backlog students regardless of session!)
        matched_profiles = StudentProfile.objects.select_related("user").filter(
            student_id__in=clean_ids,
            user__approval_status=User.ApprovalStatus.APPROVED,
        )
        notifs = [
            Notification(
                recipient=sp.user,
                title=f"Physical Marksheet Ready: {exam_title}",
                message=f"Collect your original physical marksheet ({sp.student_id}) from CSE Seminar Library. {message}",
                link="/library",
                category="MARKSHEET",
            )
            for sp in matched_profiles
            if sp.user_id != u.id
        ]
        if notifs:
            Notification.objects.bulk_create(notifs)

        data = self._serialize(notice, include_ids=True)
        data["notified_registered_count"] = len(notifs)
        return Response(data, status=201)


class DepartmentNoticeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def _serialize(self, n: DepartmentNotice) -> dict:
        return {
            "id": n.id,
            "title": n.title,
            "body": n.body,
            "target_role": n.target_role,
            "target_program": n.target_program,
            "target_session": n.target_session,
            "posted_by_name": n.posted_by_name,
            "attachment_name": n.attachment_name,
            "attachment_data": n.attachment_data,
            "is_pinned": n.is_pinned,
            "created_at": n.created_at,
        }

    def get(self, request):
        from django.db.models import Q
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        qs = DepartmentNotice.objects.filter(department=dept)
        if u.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER):
            if u.role in (User.Role.TEACHER, User.Role.EXAM_CONTROLLER):
                qs = qs.filter(Q(target_role="ALL") | Q(target_role="TEACHER") | Q(target_role=u.role))
            elif u.role == User.Role.ALUMNI or (hasattr(u, "student_profile") and u.student_profile.is_alumni):
                qs = qs.filter(Q(target_role="ALL") | Q(target_role="ALUMNI") | Q(target_role=u.role))
            else:
                qs = qs.filter(Q(target_role="ALL") | Q(target_role=u.role))
            if u.role == User.Role.STUDENT and hasattr(u, "student_profile"):
                sp = u.student_profile
                if sp.session:
                    qs = qs.filter(Q(target_session__iexact="All") | Q(target_session=sp.session.name))
                if sp.program and sp.program.name:
                    prog_name = sp.program.name.lower()
                    if "m.sc" in prog_name or "msc" in prog_name:
                        qs = qs.filter(Q(target_program__iexact="All") | Q(target_program__iexact="MSc"))
                    else:
                        qs = qs.filter(Q(target_program__iexact="All") | Q(target_program__iexact="BSc"))
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(body__icontains=q) | Q(posted_by_name__icontains=q))
        return Response([self._serialize(n) for n in qs])

    def post(self, request):
        from django.db.models import Q
        u = request.user
        allowed = (
            User.Role.SUPER_ADMIN,
            User.Role.CHAIRMAN,
            User.Role.DEPT_REGISTER,
            User.Role.TEACHER,
            User.Role.EXAM_CONTROLLER,
            User.Role.SEMINAR_LIBRARIAN,
        )
        if u.role not in allowed and not u.is_superuser:
            return Response({"detail": "Only Staff, Register, Chairman, or Teachers can publish notices."}, status=403)
        title = (request.data.get("title") or "").strip()
        if not title:
            return Response({"detail": "Notice title is required."}, status=400)
        dept = u.department or Department.objects.filter(code="CSE").first()
        target_role = (request.data.get("target_role") or "STUDENT").strip().upper()
        target_program = (request.data.get("target_program") or "BSc").strip()
        target_session = (request.data.get("target_session") or "All").strip()
        attachment_data = request.data.get("attachment_data") or ""
        if attachment_data:
            ok_att, att_err = validate_safe_data_uri(attachment_data, image_only=False)
            if not ok_att:
                return Response({"detail": att_err}, status=400)
        can_pin = u.role in (User.Role.DEPT_REGISTER, User.Role.SUPER_ADMIN) or u.is_superuser
        is_pinned_val = bool(request.data.get("is_pinned", False)) if can_pin else False
        n = DepartmentNotice.objects.create(
            department=dept,
            title=title,
            body=(request.data.get("body") or "").strip(),
            target_role=target_role,
            target_program=target_program,
            target_session=target_session,
            posted_by=u,
            posted_by_name=u.full_name,
            attachment_name=(request.data.get("attachment_name") or "").strip(),
            attachment_data=attachment_data,
            is_pinned=is_pinned_val,
        )
        # Strictly targeted notifications (irrelevant roles/programs/sessions are NEVER notified)
        recipients = User.objects.filter(
            department=dept, approval_status=User.ApprovalStatus.APPROVED
        ).exclude(id=u.id)

        if target_role == "STUDENT":
            recipients = recipients.filter(role=User.Role.STUDENT)
            if target_program.lower() == "msc":
                recipients = recipients.filter(student_profile__program__name__icontains="M.Sc")
            elif target_program.lower() == "bsc":
                recipients = recipients.filter(
                    Q(student_profile__program__name__icontains="B.Sc") | Q(student_profile__program__isnull=True)
                )
            if target_session.lower() != "all":
                recipients = recipients.filter(student_profile__session__name=target_session)
        elif target_role == "TEACHER":
            # Chairman & Batch Exam Controller are also Teachers in the department
            recipients = recipients.filter(
                role__in=[User.Role.TEACHER, User.Role.CHAIRMAN, User.Role.EXAM_CONTROLLER]
            )
        elif target_role == "ALUMNI":
            recipients = recipients.filter(
                Q(role=User.Role.ALUMNI) | Q(student_profile__is_alumni=True)
            )
            if target_session.lower() != "all":
                recipients = recipients.filter(student_profile__session__name=target_session)
        elif target_role == "ALL":
            if target_session.lower() != "all":
                recipients = recipients.filter(
                    ~Q(role=User.Role.STUDENT) | Q(student_profile__session__name=target_session)
                )
            if target_program.lower() == "msc":
                recipients = recipients.filter(
                    ~Q(role=User.Role.STUDENT) | Q(student_profile__program__name__icontains="M.Sc")
                )
            elif target_program.lower() == "bsc":
                recipients = recipients.filter(
                    ~Q(role=User.Role.STUDENT)
                    | Q(student_profile__program__name__icontains="B.Sc")
                    | Q(student_profile__program__isnull=True)
                )
        else:
            recipients = recipients.filter(role=target_role)

        recipients = recipients.distinct()
        # Auto-create Classrooms & notify assigned Teachers whenever a Teacher Allotment / Course Allotment notice is published!
        allotment_keywords = ("allotment", "course allotment", "teacher allotment", "class routine")
        if any(kw in f"{title} {body}".lower() for kw in allotment_keywords):
            from .classroom_sync import sync_classrooms_from_allotment
            sync_classrooms_from_allotment(notify_teachers=True)
        audience_parts = [target_role]
        if target_role in ("STUDENT", "ALL") and target_program.lower() != "all":
            audience_parts.append(target_program)
        if target_session.lower() != "all":
            audience_parts.append(target_session)
        audience_tag = " · ".join(audience_parts)

        snippet = n.body[:160] + ("..." if len(n.body) > 160 else "")
        notifs = [
            Notification(
                recipient=rec,
                title=f"Notice ({audience_tag}): {n.title}",
                message=snippet or f"New targeted notice posted by {u.full_name}.",
                link="/notices",
                category="NOTICE",
            )
            for rec in recipients
        ]
        if notifs:
            Notification.objects.bulk_create(notifs)
        from apps.accounts.models import AuditLog
        AuditLog.objects.create(
            actor=u,
            actor_role=u.role,
            department=dept,
            action="NOTICE_PUBLISHED",
            target=n.title[:190],
            details={
                "notice_id": n.id,
                "target_summary": audience_tag,
                "attachment_name": n.attachment_name,
                "is_pinned": n.is_pinned,
                "notified_count": len(notifs),
            },
        )
        if n.is_pinned:
            AuditLog.objects.create(
                actor=u,
                actor_role=u.role,
                department=dept,
                action="NOTICE_PINNED",
                target=n.title[:190],
                details={"notice_id": n.id, "is_pinned": True},
            )
        data = self._serialize(n)
        data["notified_count"] = len(notifs)
        data["target_summary"] = audience_tag
        return Response(data, status=201)


class DepartmentNoticeDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, notice_id: int):
        """Registrar decides Pin/Unpin; Staff/Registrar/Chairman/Poster can add/update Attachments. All actions logged to AuditLog."""
        from apps.accounts.models import AuditLog

        u = request.user
        n = DepartmentNotice.objects.filter(id=notice_id).first()
        if not n:
            return Response({"detail": "Notice not found."}, status=404)

        changed_fields = []
        # 1. Pin / Unpin — strictly Registrar (or Super Admin)
        if "is_pinned" in request.data:
            if u.role not in (User.Role.DEPT_REGISTER, User.Role.SUPER_ADMIN) and not u.is_superuser:
                return Response({"detail": "Only the Departmental Register can Pin or Unpin notices."}, status=403)
            new_pin = bool(request.data.get("is_pinned"))
            if n.is_pinned != new_pin:
                n.is_pinned = new_pin
                changed_fields.append("is_pinned")
                AuditLog.objects.create(
                    actor=u,
                    actor_role=u.role,
                    department=n.department,
                    action="NOTICE_PINNED" if new_pin else "NOTICE_UNPINNED",
                    target=n.title[:190],
                    details={"notice_id": n.id, "is_pinned": new_pin},
                )

        # 2. Add / Update Attachment
        if "attachment_data" in request.data:
            allowed_att = (
                User.Role.DEPT_REGISTER,
                User.Role.CHAIRMAN,
                User.Role.SUPER_ADMIN,
                User.Role.TEACHER,
                User.Role.EXAM_CONTROLLER,
                User.Role.SEMINAR_LIBRARIAN,
            )
            if u.role not in allowed_att and n.posted_by_id != u.id and not u.is_superuser:
                return Response({"detail": "You do not have permission to attach files to this notice."}, status=403)
            att_data = request.data.get("attachment_data") or ""
            att_name = (request.data.get("attachment_name") or "").strip()
            if att_data:
                ok_att, att_err = validate_safe_data_uri(att_data, image_only=False)
                if not ok_att:
                    return Response({"detail": att_err}, status=400)
            n.attachment_data = att_data
            n.attachment_name = att_name
            changed_fields.extend(["attachment_data", "attachment_name"])
            AuditLog.objects.create(
                actor=u,
                actor_role=u.role,
                department=n.department,
                action="NOTICE_ATTACHMENT_ADDED",
                target=n.title[:190],
                details={"notice_id": n.id, "attachment_name": att_name or "Removed"},
            )

        if changed_fields:
            n.save(update_fields=list(set(changed_fields)))

        return Response(DepartmentNoticeView()._serialize(n))

    def delete(self, request, notice_id: int):
        from apps.accounts.models import AuditLog

        u = request.user
        if u.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER) and not u.is_superuser:
            return Response({"detail": "Only Admin, Chairman, or Register can delete notices."}, status=403)
        n = DepartmentNotice.objects.filter(id=notice_id).first()
        if not n:
            return Response({"detail": "Notice not found."}, status=404)
        title_copy = n.title
        dept_copy = n.department
        n.delete()
        AuditLog.objects.create(
            actor=u,
            actor_role=u.role,
            department=dept_copy,
            action="NOTICE_DELETED",
            target=title_copy[:190],
            details={"notice_id": notice_id},
        )
        return Response({"status": "deleted", "id": notice_id})


class WeeklyNoticeAuditPdfView(APIView):
    """GET: Download Weekly Notice & Registrar Pin/Attachment Audit Log PDF.
    POST: Notify Chairman with the Weekly PDF report notification immediately.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from datetime import timedelta
        from django.http import HttpResponse
        from django.utils import timezone
        from apps.accounts.models import AuditLog
        from .weekly_pdf import build_weekly_notice_audit_pdf

        u = request.user
        if u.role not in (User.Role.CHAIRMAN, User.Role.DEPT_REGISTER, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Chairman, Departmental Register, or Admin can download the weekly audit PDF."}, status=403)
        dept = u.department or Department.objects.filter(code="CSE").first()
        now = timezone.localtime()
        week_start = now - timedelta(days=7)
        notice_actions = [
            "NOTICE_PUBLISHED",
            "NOTICE_PINNED",
            "NOTICE_UNPINNED",
            "NOTICE_ATTACHMENT_ADDED",
            "NOTICE_DELETED",
        ]
        logs = list(
            AuditLog.objects.filter(
                department=dept,
                action__in=notice_actions,
                created_at__gte=week_start,
            ).select_related("actor")
        )
        pdf_bytes = build_weekly_notice_audit_pdf(
            dept_name=dept.name if dept else "Department of CSE",
            logs=logs,
            week_start=week_start,
            week_end=now,
        )
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="MBSTU_CSE_Weekly_Notice_Audit_{now.strftime("%Y-%m-%d")}.pdf"'
        return resp

    def post(self, request):
        from .weekly_pdf import maybe_notify_chairman_weekly_report

        u = request.user
        if u.role not in (User.Role.CHAIRMAN, User.Role.DEPT_REGISTER, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Chairman, Departmental Register, or Admin can dispatch weekly reports."}, status=403)
        dept = u.department or Department.objects.filter(code="CSE").first()
        count = maybe_notify_chairman_weekly_report(dept, force=True)
        return Response({
            "status": "sent",
            "notified_chairmen": count,
            "download_url": "/api/notices/weekly-report-pdf/",
        })


class NotificationListView(APIView):
    """Returns the logged-in user's targeted notifications + unread count."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if request.user.role == User.Role.CHAIRMAN:
            from .weekly_pdf import maybe_notify_chairman_weekly_report
            dept = request.user.department or Department.objects.filter(code="CSE").first()
            maybe_notify_chairman_weekly_report(dept, force=False)
        qs = Notification.objects.filter(recipient=request.user)[:25]
        unread = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({
            "unread_count": unread,
            "items": [
                {
                    "id": n.id,
                    "title": n.title,
                    "message": n.message,
                    "link": n.link,
                    "category": n.category,
                    "is_read": n.is_read,
                    "created_at": n.created_at,
                }
                for n in qs
            ],
        })

    def post(self, request):
        notif_id = request.data.get("id")
        if notif_id:
            Notification.objects.filter(id=notif_id, recipient=request.user).update(is_read=True)
        else:
            Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
        return Response({"status": "ok"})


class ExamControllerResultPublishView(APIView):
    """Exam Controller / Chairman / Admin publishes an official MBSTU Result PDF:
    - Automatically detects Regular vs cross-session Backlog candidates.
    - Stores PublishedResultRecord for EVERY ID (registered or unregistered).
    - Immediately updates currently registered StudentProfiles + notifies them.
    - Unregistered IDs automatically claim all results the moment they sign up!
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        u = request.user
        if u.role not in (User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not u.is_superuser:
            return Response({"detail": "Only Exam Controller, Chairman, or Admin can publish official results."}, status=403)

        pdf_file = request.FILES.get("file")
        ok_pdf, pdf_err = validate_pdf_upload(pdf_file)
        if not ok_pdf:
            return Response({"detail": pdf_err}, status=400)

        semester_code = (request.data.get("semester_code") or "1Y1S").strip().upper()
        primary_id_prefix = (request.data.get("primary_id_prefix") or "CE24").strip().upper()
        dept = u.department or Department.objects.filter(code="CSE").first()

        from apps.departments.result_parser import parse_mbstu_result_pdf_bytes
        from apps.departments.result_sync import sync_published_results_for_student

        try:
            rows = parse_mbstu_result_pdf_bytes(
                pdf_file.read(),
                semester_code=semester_code,
                primary_id_prefix=primary_id_prefix,
            )
        except Exception as exc:
            return Response({"detail": f"Could not parse Result PDF: {exc}"}, status=400)

        regular_count = 0
        backlog_count = 0
        updated_profiles: list[str] = []
        staged_unregistered: list[str] = []

        for row in rows:
            PublishedResultRecord.objects.update_or_create(
                department=dept,
                student_id=row["student_id"],
                semester_code=row["semester_code"],
                is_backlog=row["is_backlog"],
                defaults={
                    "candidate_name": row["candidate_name"],
                    "base_semester_code": row["base_semester_code"],
                    "exam_title": row["exam_title"],
                    "held_in": row["held_in"],
                    "publication_date": row["publication_date"],
                    "credits_taken": row["credits_taken"],
                    "credits_earned": row["credits_earned"],
                    "lost_courses": row["lost_courses"],
                    "gpa": row["gpa"],
                    "letter_grade": row["letter_grade"],
                },
            )
            if row["is_backlog"]:
                backlog_count += 1
            else:
                regular_count += 1

            sp = StudentProfile.objects.select_related("user").filter(student_id__iexact=row["student_id"]).first()
            if sp:
                sync_published_results_for_student(sp, notify=True)
                updated_profiles.append(sp.student_id)
            else:
                staged_unregistered.append(row["student_id"])

        AuditLog.objects.create(
            actor=u,
            actor_role=u.role,
            department=dept,
            action="OFFICIAL_RESULT_PUBLISHED",
            target=f"{semester_code} ({len(rows)} students)",
            details={
                "regular": regular_count,
                "backlog": backlog_count,
                "updated_now": len(updated_profiles),
                "staged_for_signup": len(staged_unregistered),
            },
        )
        return Response({
            "status": "ok",
            "semester_code": semester_code,
            "total_records": len(rows),
            "regular_count": regular_count,
            "backlog_count": backlog_count,
            "updated_profiles_now": updated_profiles,
            "staged_for_future_registration": len(staged_unregistered),
            "message": (
                f"Published {len(rows)} results ({regular_count} Regular, {backlog_count} Backlog). "
                f"Updated {len(updated_profiles)} registered profile(s) immediately; "
                f"{len(staged_unregistered)} unregistered ID(s) staged to auto-populate on signup."
            ),
        })


def _serialize_classroom_card(c: Classroom, user: User) -> dict:
    is_my_class = bool(
        c.teacher_id == user.id
        or (user.full_name and c.teacher_name and user.full_name.strip().lower() == c.teacher_name.strip().lower())
    )
    return {
        "id": c.id,
        "course_code": c.course_code,
        "course_title": c.course_title,
        "semester_code": c.semester_code,
        "session_name": c.session.name,
        "batch_label": c.session.batch_label,
        "teacher_id": c.teacher_id,
        "teacher_name": c.teacher_name,
        "teacher_initial": c.teacher_initial,
        "join_code": c.join_code,
        "theme_color": c.theme_color,
        "schedule_summary": c.schedule_summary,
        "posts_count": c.posts.count(),
        "assignments_count": c.posts.filter(post_type=ClassroomPost.PostType.ASSIGNMENT).count(),
        "is_my_class": is_my_class,
        "can_manage": bool(
            is_my_class
            or user.role == User.Role.SUPER_ADMIN
            or user.is_superuser
        ),
    }


class ClassroomListView(APIView):
    """GET /api/classrooms/ — Google Classroom-style list of course rooms for Students (Current + Backlog) and Teachers."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        if not Classroom.objects.filter(department=dept).exists():
            from .classroom_sync import sync_classrooms_from_allotment
            sync_classrooms_from_allotment(notify_teachers=False)

        all_rooms = Classroom.objects.select_related("session", "teacher").prefetch_related("posts").filter(
            department=dept, is_active=True
        )
        if u.role in (User.Role.STUDENT, User.Role.ALUMNI) and hasattr(u, "student_profile"):
            sp = u.student_profile
            backlog_codes = [c.strip().upper() for c in (sp.backlog_courses or "").split(",") if c.strip()]
            reg_codes = [c.strip().upper() for c in (sp.regular_courses or "").split(",") if c.strip()]

            current_rooms = []
            backlog_rooms = []
            for room in all_rooms:
                if sp.session_id and room.session_id == sp.session_id:
                    current_rooms.append(_serialize_classroom_card(room, u))
                elif room.course_code.upper() in backlog_codes:
                    backlog_rooms.append(_serialize_classroom_card(room, u))
            if not current_rooms and reg_codes:
                for room in all_rooms:
                    if room.course_code.upper() in reg_codes:
                        current_rooms.append(_serialize_classroom_card(room, u))
            return Response({
                "role_scope": "STUDENT",
                "session_name": sp.session.name if sp.session else "",
                "batch_label": sp.session.batch_label if sp.session else "",
                "current_classrooms": current_rooms,
                "backlog_classrooms": backlog_rooms,
            })

        cards = [_serialize_classroom_card(r, u) for r in all_rooms]
        if u.role in (User.Role.CHAIRMAN, User.Role.TEACHER, User.Role.EXAM_CONTROLLER) and not u.is_superuser:
            cards = [c for c in cards if c["is_my_class"]]
        cards.sort(key=lambda x: (0 if x["is_my_class"] else 1, x["semester_code"], x["course_code"]))
        return Response({
            "role_scope": "TEACHER",
            "current_classrooms": cards,
            "backlog_classrooms": [],
        })


class ClassroomAllotmentPublishView(APIView):
    """POST /api/classrooms/publish-allotment/ — Chairman/Admin publishes Teacher Allotment Notice, auto-creates all Classrooms, and notifies every Teacher."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        u = request.user
        if u.role not in (User.Role.CHAIRMAN, User.Role.SUPER_ADMIN, User.Role.DEPT_REGISTER) and not u.is_superuser:
            return Response({"detail": "Only Chairman, Departmental Register, or Admin can publish Teacher Allotment."}, status=403)
        dept = u.department or Department.objects.filter(code="CSE").first()
        from .classroom_sync import sync_classrooms_from_allotment
        res = sync_classrooms_from_allotment(notify_teachers=True)
        DepartmentNotice.objects.create(
            department=dept,
            posted_by=u,
            title="Official Teacher Allotment & Smart Classrooms Activated (Effective 26/09/2026)",
            body=(
                f"Teacher allotment for all active CSE semesters has been published. "
                f"{res['total_classrooms']} Smart Classrooms are active and {res['teachers_notified']} course teachers have been notified."
            ),
            target_role="TEACHER",
            target_program="All",
            target_session="All",
            is_pinned=True,
        )
        AuditLog.objects.create(
            actor=u, actor_role=u.role, department=dept,
            action="TEACHER_ALLOTMENT_PUBLISHED",
            target=f"{res['total_classrooms']} classrooms",
            details=res,
        )
        return Response({
            "status": "ok",
            **res,
            "message": f"Teacher Allotment published! {res['total_classrooms']} classrooms synced ({res['created']} new) and {res['teachers_notified']} teachers notified.",
        })


class ClassroomDetailView(APIView):
    """GET /api/classrooms/<classroom_id>/ — Full Google Classroom workspace (Stream, Classwork, People, Submissions)."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, classroom_id: int):
        u = request.user
        room = Classroom.objects.select_related("session", "teacher", "department").filter(id=classroom_id).first()
        if not room:
            return Response({"detail": "Classroom not found."}, status=404)

        card = _serialize_classroom_card(room, u)
        if u.role in (User.Role.CHAIRMAN, User.Role.TEACHER, User.Role.EXAM_CONTROLLER) and not u.is_superuser and not card["is_my_class"]:
            return Response({"detail": "You can only access classrooms for your own assigned courses."}, status=403)
        posts_qs = room.posts.prefetch_related("comments", "submissions").all()
        posts_data = []
        for p in posts_qs:
            my_sub = None
            subs_list = []
            if p.post_type == ClassroomPost.PostType.ASSIGNMENT:
                for sub in p.submissions.all():
                    sub_obj = {
                        "id": sub.id,
                        "student_id_code": sub.student_id_code,
                        "student_name": sub.student_name,
                        "submission_text": sub.submission_text,
                        "attachment_url": sub.attachment_url,
                        "attachment_name": sub.attachment_name,
                        "grade": sub.grade,
                        "feedback": sub.feedback,
                        "submitted_at": sub.submitted_at.isoformat(),
                    }
                    if sub.student_id == u.id:
                        my_sub = sub_obj
                    if card["can_manage"]:
                        subs_list.append(sub_obj)
            posts_data.append({
                "id": p.id,
                "post_type": p.post_type,
                "post_type_label": p.get_post_type_display(),
                "title": p.title,
                "body": p.body,
                "author_name": p.author_name,
                "attachment_url": p.attachment_url,
                "attachment_name": p.attachment_name,
                "due_date": p.due_date,
                "points": p.points,
                "created_at": p.created_at.isoformat(),
                "comments": [
                    {
                        "id": cm.id,
                        "author_name": cm.author_name,
                        "author_role": cm.author_role,
                        "body": cm.body,
                        "created_at": cm.created_at.isoformat(),
                    }
                    for cm in p.comments.all()
                ],
                "my_submission": my_sub,
                "submissions": subs_list,
                "submissions_count": p.submissions.count(),
            })

        roster = list(
            BatchRoster.objects.filter(department=room.department, session=room.session)
            .order_by("display_order", "student_id")
            .values("student_id", "full_name", "is_readmission")
        )
        return Response({
            "classroom": card,
            "posts": posts_data,
            "people": {
                "teacher": {
                    "name": room.teacher_name,
                    "initial": room.teacher_initial,
                    "email": room.teacher.email if room.teacher else "",
                },
                "students": roster,
                "student_count": len(roster),
            },
        })


class ClassroomPostCreateView(APIView):
    """POST /api/classrooms/<classroom_id>/posts/ — Teacher posts Announcement, Slide, Assignment, Lab Sheet, or Material."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, classroom_id: int):
        u = request.user
        room = Classroom.objects.select_related("session", "department").filter(id=classroom_id).first()
        if not room:
            return Response({"detail": "Classroom not found."}, status=404)
        card = _serialize_classroom_card(room, u)
        if u.role in (User.Role.CHAIRMAN, User.Role.TEACHER, User.Role.EXAM_CONTROLLER) and not u.is_superuser and not card["is_my_class"]:
            return Response({"detail": "You can only access classrooms for your own assigned courses."}, status=403)
        if not card["can_manage"]:
            return Response({"detail": "Only the course teacher, Chairman, or Admin can post in this classroom."}, status=403)

        title = (request.data.get("title") or "").strip()
        if not title:
            return Response({"detail": "Title is required."}, status=400)
        post_type = (request.data.get("post_type") or "ANNOUNCEMENT").upper()
        if post_type not in ClassroomPost.PostType.values:
            post_type = ClassroomPost.PostType.ANNOUNCEMENT
        attachment_url = (request.data.get("attachment_url") or "").strip()
        if attachment_url.startswith("data:"):
            ok, err = validate_safe_data_uri(attachment_url)
            if not ok:
                return Response({"detail": err}, status=400)

        post = ClassroomPost.objects.create(
            classroom=room,
            author=u,
            author_name=u.full_name or u.username,
            post_type=post_type,
            title=title,
            body=(request.data.get("body") or "").strip(),
            attachment_url=attachment_url,
            attachment_name=(request.data.get("attachment_name") or "").strip(),
            due_date=(request.data.get("due_date") or "").strip(),
            points=int(request.data.get("points") or 10),
        )
        enrolled = StudentProfile.objects.select_related("user").filter(
            session=room.session, user__approval_status=User.ApprovalStatus.APPROVED
        )
        for sp in enrolled:
            Notification.objects.create(
                recipient=sp.user,
                title=f"[{room.course_code}] New {post.get_post_type_display()}: {post.title}",
                message=f"{u.full_name} posted in {room.course_code} ({room.course_title}).",
                link="/classroom",
                category="CLASSROOM",
            )
        return Response({"id": post.id, "status": "created"}, status=201)


class ClassroomPostDeleteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, classroom_id: int, post_id: int):
        u = request.user
        room = Classroom.objects.filter(id=classroom_id).first()
        if not room:
            return Response({"detail": "Classroom not found."}, status=404)
        if not _serialize_classroom_card(room, u)["can_manage"]:
            return Response({"detail": "Not authorized."}, status=403)
        post = ClassroomPost.objects.filter(id=post_id, classroom=room).first()
        if not post:
            return Response({"detail": "Post not found."}, status=404)
        post.delete()
        return Response({"deleted": True, "id": post_id})


class ClassroomCommentCreateView(APIView):
    """POST /api/classrooms/posts/<post_id>/comments/ — Add a class comment on any stream post."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, post_id: int):
        u = request.user
        post = ClassroomPost.objects.filter(id=post_id).first()
        if not post:
            return Response({"detail": "Post not found."}, status=404)
        body = (request.data.get("body") or "").strip()
        if not body:
            return Response({"detail": "Comment cannot be empty."}, status=400)
        cm = ClassroomComment.objects.create(
            post=post,
            author=u,
            author_name=u.full_name or u.username,
            author_role=u.get_role_display(),
            body=body,
        )
        return Response({
            "id": cm.id,
            "author_name": cm.author_name,
            "author_role": cm.author_role,
            "body": cm.body,
            "created_at": cm.created_at.isoformat(),
        }, status=201)


class AssignmentSubmissionView(APIView):
    """POST /api/classrooms/posts/<post_id>/submit/ — Student turns in assignment; Teacher grades submission."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, post_id: int):
        u = request.user
        post = ClassroomPost.objects.select_related("classroom").filter(id=post_id).first()
        if not post or post.post_type != ClassroomPost.PostType.ASSIGNMENT:
            return Response({"detail": "Assignment not found."}, status=404)

        action = (request.data.get("action") or "submit").strip().lower()
        if action == "grade":
            if not _serialize_classroom_card(post.classroom, u)["can_manage"]:
                return Response({"detail": "Only the course teacher can grade submissions."}, status=403)
            sub = AssignmentSubmission.objects.filter(id=request.data.get("submission_id"), post=post).first()
            if not sub:
                return Response({"detail": "Submission not found."}, status=404)
            sub.grade = str(request.data.get("grade") or "").strip()
            sub.feedback = (request.data.get("feedback") or "").strip()
            sub.save(update_fields=["grade", "feedback"])
            Notification.objects.create(
                recipient=sub.student,
                title=f"[{post.classroom.course_code}] Assignment Graded: {post.title}",
                message=f"Grade: {sub.grade}/{post.points}. {sub.feedback}",
                link="/classroom",
                category="CLASSROOM",
            )
            return Response({"status": "graded", "id": sub.id, "grade": sub.grade, "feedback": sub.feedback})

        sid = u.student_profile.student_id if hasattr(u, "student_profile") else u.username
        attachment_url = (request.data.get("attachment_url") or "").strip()
        if attachment_url.startswith("data:"):
            ok, err = validate_safe_data_uri(attachment_url)
            if not ok:
                return Response({"detail": err}, status=400)
        sub, _ = AssignmentSubmission.objects.update_or_create(
            post=post,
            student=u,
            defaults={
                "student_id_code": sid,
                "student_name": u.full_name or u.username,
                "submission_text": (request.data.get("submission_text") or "").strip(),
                "attachment_url": attachment_url,
                "attachment_name": (request.data.get("attachment_name") or "").strip(),
            },
        )
        return Response({"status": "submitted", "id": sub.id})