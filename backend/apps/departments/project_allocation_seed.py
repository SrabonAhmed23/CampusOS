"""Seeds official MBSTU CSE-3116 (Software Development Project-II & Industrial Tour, 3Y1S, Session 2023-24)
Project Supervisor Allocation Notice (Ref: মাভাবিপ্রবি/সিএসই/বিজ্ঞপ্তি/৮০/২০২৬, 28 Sep 2026)
for all 61 students and notifies registered students & assigned teachers.
"""
from apps.accounts.models import StudentProfile, User
from .models import AcademicSession, BatchRoster, Department, DepartmentNotice, Notification, ProjectAllocation


def _resolve_supervisor_username(student_id: str) -> tuple[str, str]:
    sid = student_id.upper()
    if sid in ("CE24062", "CE23034", "CE23035", "CE23038", "CE23049", "CE23052", "CE23057"):
        return ("shisir_cse", "Shisir Mia")
    if sid.startswith("CE24"):
        num = int(sid[4:])
        if 2 <= num <= 8:
            return ("mehedi_cse", "Professor Dr. Mehedi Hasan Talukder")
        if 9 <= num <= 16:
            return ("motiur_cse", "Professor Dr. Mohammad Motiur Rahman")
        if 17 <= num <= 22:
            return ("mostofa_cse", "Professor Dr. Mostofa Kamal Nasir")
        if 23 <= num <= 30:
            return ("sazzad_cse", "Professor Dr. Md. Sazzad Hossain")
        if 31 <= num <= 37:
            return ("mahbuba_cse", "Professor Dr. Mahbuba Begum")
        if 38 <= num <= 46:
            return ("hadifur_cse", "Mohammed Hadifur Rahman")
        if 47 <= num <= 53:
            return ("mahfuz_cse", "Md. Mahfuz Reza")
        if 54 <= num <= 61:
            return ("delowar_cse", "A S M Delowar Hossain")
    return ("shisir_cse", "Shisir Mia")


def seed_cse3116_project_allocations(notify: bool = True) -> dict:
    dept = Department.objects.filter(code="CSE").first()
    sess = AcademicSession.objects.filter(name="2023-24").first()
    if not dept or not sess:
        return {"allocated": 0, "students_notified": 0, "teachers_notified": 0}

    roster = list(BatchRoster.objects.filter(department=dept, session=sess).order_by("display_order", "student_id"))
    teacher_map = {
        u.username: u
        for u in User.objects.filter(role__in=[User.Role.TEACHER, User.Role.CHAIRMAN, User.Role.EXAM_CONTROLLER])
    }

    allocated_count = 0
    teacher_counts: dict[str, int] = {}
    student_to_sup: dict[str, str] = {}

    for row in roster:
        uname, sup_name = _resolve_supervisor_username(row.student_id)
        sup_user = teacher_map.get(uname)
        ProjectAllocation.objects.update_or_create(
            department=dept,
            session=sess,
            course_code="CSE3116",
            student_id=row.student_id.upper(),
            defaults={
                "semester_code": "3Y1S",
                "course_title": "Software Development Project-II and Industrial Tour",
                "student_name": row.full_name,
                "supervisor": sup_user,
                "supervisor_name": sup_user.full_name if sup_user else sup_name,
                "project_note": "Must be implemented using C++ or Java (Ref: Notice 80/2026)",
            },
        )
        allocated_count += 1
        teacher_counts[uname] = teacher_counts.get(uname, 0) + 1
        student_to_sup[row.student_id.upper()] = sup_user.full_name if sup_user else sup_name

    students_notified = 0
    teachers_notified = 0
    if notify:
        # Notify all registered students listed in the allocation
        for sp in StudentProfile.objects.select_related("user").filter(student_id__in=list(student_to_sup.keys())):
            sup_nm = student_to_sup[sp.student_id.upper()]
            ntitle = f"CSE3116 Project Supervisor Allocated: {sup_nm}"
            if not Notification.objects.filter(recipient=sp.user, title=ntitle).exists():
                Notification.objects.create(
                    recipient=sp.user,
                    title=ntitle,
                    message=(
                        f"Your Software Development Project-II & Industrial Tour (CSE-3116, 3Y1S) supervisor is {sup_nm}. "
                        f"Projects must be implemented using C++ or Java. Book a consultation slot to get started."
                    ),
                    link="/consultations",
                    category="NOTICE",
                )
                students_notified += 1

        # Notify all 9 assigned supervisor teachers
        for uname, cnt in teacher_counts.items():
            tu = teacher_map.get(uname)
            if not tu:
                continue
            ntitle = f"CSE3116 Project Supervision Allotted ({cnt} Students — 2023-24)"
            if not Notification.objects.filter(recipient=tu, title=ntitle).exists():
                Notification.objects.create(
                    recipient=tu,
                    title=ntitle,
                    message=(
                        f"You have been assigned {cnt} students from 21st Batch (2023-24, 3Y1S) for Software Development Project-II (CSE-3116). "
                        f"View your supervised students list inside Consultations (sortable by Session)."
                    ),
                    link="/consultations",
                    category="NOTICE",
                )
                teachers_notified += 1

        # Also publish official Department Notice with official PDF attachment
        import base64
        from pathlib import Path

        pdf_path = Path(__file__).resolve().parent / "assets" / "CSE-3116_Project_Teacher_Allocation_Notice.pdf"
        att_name = ""
        att_data = ""
        if pdf_path.exists():
            att_name = pdf_path.name
            att_data = "data:application/pdf;base64," + base64.b64encode(pdf_path.read_bytes()).decode("ascii")

        chairman = teacher_map.get("mehedi_cse") or User.objects.filter(role=User.Role.CHAIRMAN).first()
        notice_title = "CSE-3116 Project Supervisor Allocation — 3rd Year 1st Semester (Session 2023-24)"
        existing_notice = DepartmentNotice.objects.filter(department=dept, title=notice_title).first()
        if chairman and not existing_notice:
            DepartmentNotice.objects.create(
                department=dept,
                posted_by=chairman,
                posted_by_name=chairman.full_name,
                title=notice_title,
                body=(
                    "Software Development Project-II and Industrial Tour (CSE-3116) supervisor allocation for 21st Batch (2023-24, 3Y1S) has been published "
                    "(Ref: মাভাবিপ্রবি/সিএসই/বিজ্ঞপ্তি/৮০/২০২৬, 28 Sep 2026). All 3Y1S projects must be completed using C++ or Java. "
                    "Students can view their assigned supervisor and book consultation slots directly in the Consultations section."
                ),
                target_role="ALL",
                target_program="BSc",
                target_session="2023-24",
                attachment_name=att_name,
                attachment_data=att_data,
                is_pinned=True,
            )
        elif existing_notice and att_data and not existing_notice.attachment_data:
            existing_notice.attachment_name = att_name
            existing_notice.attachment_data = att_data
            existing_notice.save(update_fields=["attachment_name", "attachment_data"])

    return {
        "allocated": allocated_count,
        "students_notified": students_notified,
        "teachers_notified": teachers_notified,
        "teacher_counts": teacher_counts,
    }
