from django.conf import settings
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import AuditLog, StudentProfile, User
from .models import (
    Department, AcademicSession, ResidentialHall, Course, CourseOffering,
    FacultyMember, BatchRoster, CTMarksSheet, CTMarkEntry, KnowledgeResource,
    ConsultationSlot, ConsultationBooking, LibraryBookRequest, LibraryBookUpvote,
    DepartmentNotice, SeniorZipBundle,
)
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
        session_name = request.query_params.get("session", "2023-24")
        # Students & Alumni can only view CT marks for their own session
        if request.user.role in (User.Role.STUDENT, User.Role.ALUMNI) and hasattr(request.user, "student_profile"):
            sp = request.user.student_profile
            if sp.session:
                session_name = sp.session.name
        course_code = request.query_params.get("course", "CSE2205")
        dept = request.user.department or Department.objects.filter(code="CSE").first()
        session = AcademicSession.objects.filter(name=session_name).first()
        course = Course.objects.filter(code__iexact=course_code).first()
        if not dept or not session or not course:
            return Response({"detail": "Invalid department, session, or course."}, status=status.HTTP_404_NOT_FOUND)

        default_examiner = request.user.full_name if request.user.role in (
            User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.CHAIRMAN
        ) else "Shisir Mia"
        try:
            start_yr = int(session.name.split("-")[0])
        except Exception:
            start_yr = 2023
        default_full = 30 if start_yr < 2022 else 40
        sheet, _ = CTMarksSheet.objects.get_or_create(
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
        _sync_sheet_entries_from_roster(sheet)
        data = CTMarksSheetSerializer(sheet).data

        # Students cannot see Draft marks until the teacher explicitly publishes
        if request.user.role in (User.Role.STUDENT, User.Role.ALUMNI) and sheet.status != CTMarksSheet.Status.PUBLISHED:
            data["entries"] = []
        return Response(data)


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
            sheets = (
                CTMarksSheet.objects.select_related("course", "session")
                .prefetch_related("entries")
                .filter(department=dept, session=sp.session, status=CTMarksSheet.Status.PUBLISHED)
                .order_by("course__semester_code", "course__code")
            )
            items = []
            for s in sheets:
                mine = next((e for e in s.entries.all() if e.student_id.upper() == sp.student_id.upper()), None)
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
                    "class_participation": mine.class_participation if mine else None,
                    "ct_hw_assignment": mine.ct_hw_assignment if mine else None,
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
        items = []
        for s in sheets:
            all_entries = list(s.entries.all())
            graded = sum(1 for e in all_entries if e.total_marks is not None)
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
                "graded_count": graded,
                "total_students": len(all_entries),
            })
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

        sheet, _ = CTMarksSheet.objects.get_or_create(department=dept, session=session, course=course)
        sheet.examiner = request.user
        sheet.examiner_name = request.data.get("examiner_name") or request.user.full_name
        sheet.exam_title = request.data.get("exam_title") or sheet.exam_title
        try:
            sheet.full_marks = int(request.data.get("full_marks") or 40)
        except (TypeError, ValueError):
            sheet.full_marks = 40
        sheet.manual_register_forwarded = manual_register

        if action == "publish":
            sheet.status = CTMarksSheet.Status.PUBLISHED
            sheet.published_at = timezone.now()
        else:
            sheet.status = CTMarksSheet.Status.DRAFT
        sheet.save()

        try:
            start_yr = int(session.name.split("-")[0])
        except Exception:
            start_yr = 2023
        ct_cap = 20 if start_yr < 2022 else 30

        entries_payload = request.data.get("entries", [])
        existing_map = {e.student_id: e for e in sheet.entries.all()}
        for idx, row in enumerate(entries_payload, start=1):
            sid = str(row.get("student_id", "")).strip()
            if not sid:
                continue
            cp_raw = row.get("class_participation")
            ct_raw = row.get("ct_hw_assignment")
            cp_val = None if cp_raw in (None, "") else max(0, min(10, round(float(cp_raw))))
            ct_val = None if ct_raw in (None, "") else max(0, min(ct_cap, round(float(ct_raw))))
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

        return Response(CTMarksSheetSerializer(sheet).data)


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
            qs = qs.filter(
                Q(course_code__icontains=q)
                | Q(title__icontains=q)
                | Q(teacher_name__icontains=q)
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
    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        import os
        from django.http import FileResponse, Http404
        item = KnowledgeResource.objects.filter(pk=pk).first()
        if not item or not item.archive_rel_path:
            raise Http404("Resource file not linked.")
        base = os.path.normpath(r"D:\University Years")
        full = os.path.normpath(os.path.join(base, item.archive_rel_path))
        if not full.startswith(base) or not os.path.isfile(full):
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
        upload_id = (request.data.get("upload_id") or "").strip() or uuid.uuid4().hex
        chunk_index = int(request.data.get("chunk_index", 0))
        total_chunks = int(request.data.get("total_chunks", 1))
        file_name = os.path.basename(str(request.data.get("file_name") or "senior_bundle.zip"))
        title = (request.data.get("title") or file_name.rsplit(".", 1)[0]).strip()
        year_label = (request.data.get("year_label") or "2nd Year").strip()
        chunk_file = request.FILES.get("chunk")
        if not chunk_file:
            return Response({"detail": "Missing ZIP file chunk."}, status=400)

        zip_dir = os.path.join(str(settings.MEDIA_ROOT), "knowledge_zips")
        os.makedirs(zip_dir, exist_ok=True)
        dest_path = os.path.join(zip_dir, f"{upload_id}_{file_name}")

        mode = "wb" if chunk_index == 0 else "ab"
        with open(dest_path, mode) as out:
            for part in chunk_file.chunks():
                out.write(part)

        if chunk_index + 1 < total_chunks:
            return Response({"status": "chunk_received", "upload_id": upload_id, "chunk_index": chunk_index})

        # Final chunk received — run AI folder classification!
        file_size = os.path.getsize(dest_path)
        try:
            classification = _classify_zip_folders(dest_path, year_label)
        except Exception as exc:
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
    """Download the complete ZIP bundle uploaded by a senior."""
    permission_classes = [permissions.AllowAny]

    def get(self, request, bundle_id: int):
        import os
        from django.http import FileResponse, Http404
        bundle = SeniorZipBundle.objects.filter(id=bundle_id).first()
        if not bundle or not bundle.file_path or not os.path.isfile(bundle.file_path):
            raise Http404("ZIP bundle file not found.")
        return FileResponse(open(bundle.file_path, "rb"), as_attachment=True, filename=bundle.file_name)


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


class ConsultationView(APIView):
    """Strictly between Student/Alumni and Teachers: Student books slot -> Teacher approves/rejects."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u = request.user
        if u.role not in (*TEACHER_ROLES, *STUDENT_ROLES, User.Role.SUPER_ADMIN):
            return Response({"detail": "Consultations are only available for Students, Alumni, and Teachers."}, status=403)
        slots = ConsultationSlot.objects.select_related("teacher").all()
        if u.role in STUDENT_ROLES:
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").filter(requester=u)
        elif u.role in TEACHER_ROLES:
            from django.db.models import Q
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").filter(
                Q(slot__teacher=u) | Q(slot__teacher__full_name__iexact=u.full_name)
            )
        else:
            bookings = ConsultationBooking.objects.select_related("slot", "slot__teacher", "requester").all()
        return Response({
            "slots": ConsultationSlotSerializer(slots, many=True).data,
            "bookings": ConsultationBookingSerializer(bookings, many=True).data,
        })

    def post(self, request):
        u = request.user
        action = request.data.get("action", "book")

        if action == "book":
            if u.role not in STUDENT_ROLES:
                return Response({"detail": "Only Students and Alumni can book consultation slots."}, status=403)
            slot = ConsultationSlot.objects.filter(id=request.data.get("slot_id")).first()
            if not slot:
                return Response({"detail": "Consultation slot not found."}, status=404)
            topic = (request.data.get("topic") or "").strip()
            booking = ConsultationBooking.objects.create(slot=slot, requester=u, topic=topic)
            return Response(ConsultationBookingSerializer(booking).data, status=201)

        if action == "add_slot":
            if u.role not in TEACHER_ROLES:
                return Response({"detail": "Only Teachers can add consultation slots."}, status=403)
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
        return Response(ConsultationBookingSerializer(booking).data)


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
            "created_at": n.created_at,
        }

    def get(self, request):
        from django.db.models import Q
        u = request.user
        dept = u.department or Department.objects.filter(code="CSE").first()
        qs = DepartmentNotice.objects.filter(department=dept)
        if u.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER):
            qs = qs.filter(Q(target_role="ALL") | Q(target_role=u.role))
        return Response([self._serialize(n) for n in qs])

    def post(self, request):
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
        n = DepartmentNotice.objects.create(
            department=dept,
            title=title,
            body=(request.data.get("body") or "").strip(),
            target_role=request.data.get("target_role") or "STUDENT",
            target_program=request.data.get("target_program") or "BSc",
            target_session=request.data.get("target_session") or "2023-24",
            posted_by=u,
            posted_by_name=u.full_name,
            attachment_name=(request.data.get("attachment_name") or "").strip(),
            attachment_data=request.data.get("attachment_data") or "",
        )
        return Response(self._serialize(n), status=201)