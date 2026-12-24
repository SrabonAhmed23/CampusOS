"""Seeds all 13 official MBSTU CSE 2023-24 CT Marks PDFs into CTMarksSheet + CTMarkEntry
and links each sheet to the corresponding Course Teacher's User profile!
"""
import json
import os
from datetime import datetime
from decimal import Decimal
from django.utils import timezone
from apps.accounts.models import User
from .models import AcademicSession, Course, CTMarkEntry, CTMarksSheet, Department

DATA_PATH = os.path.join(os.path.dirname(__file__), "data", "official_ct_marks_2023_24.json")


def _match_teacher_user(examiner_name: str):
    """Best-effort match examiner name to a CSE Teacher / Chairman / Exam Controller User account."""
    clean = (examiner_name or "").strip().lower()
    if not clean:
        return None
    teachers = list(
        User.objects.filter(
            role__in=[User.Role.TEACHER, User.Role.CHAIRMAN, User.Role.EXAM_CONTROLLER]
        )
    )
    # Exact or substring match
    for t in teachers:
        fn = (t.full_name or "").strip().lower()
        if fn and (fn == clean or fn in clean or clean in fn):
            return t
    # Last-two-words token match (handles "Professor Dr. Md. Sazzad Hossain" vs "Dr. Md. Sazzad Hossain")
    clean_tokens = [w for w in clean.replace(".", " ").split() if w not in ("professor", "prof", "dr", "md", "mohammad", "mohammed", "mr", "ms")]
    for t in teachers:
        fn_tokens = [w for w in (t.full_name or "").lower().replace(".", " ").split() if w not in ("professor", "prof", "dr", "md", "mohammad", "mohammed", "mr", "ms")]
        if clean_tokens and fn_tokens and len(set(clean_tokens) & set(fn_tokens)) >= min(2, len(clean_tokens)):
            return t
    return None


def _parse_published_dt(s: str):
    for fmt in ("%d-%b-%Y %I:%M %p", "%d/%m/%y", "%d/%m/%Y", "%Y-%m-%d %H:%M:%S"):
        try:
            dt = datetime.strptime((s or "").strip(), fmt)
            return timezone.make_aware(dt, timezone.get_current_timezone())
        except ValueError:
            continue
    return timezone.now()


def seed_official_ct_marks() -> dict:
    if not os.path.isfile(DATA_PATH):
        return {"sheets": 0, "entries": 0}
    dept = Department.objects.filter(code="CSE").first()
    session = AcademicSession.objects.filter(name="2023-24").first()
    if not dept or not session:
        return {"sheets": 0, "entries": 0}

    with open(DATA_PATH, "r", encoding="utf-8") as f:
        sheets_data = json.load(f)

    sheet_count = 0
    entry_count = 0
    linked_teachers = []

    for item in sheets_data:
        course = Course.objects.filter(department=dept, code__iexact=item["course_code"]).first()
        if not course:
            continue
        teacher_user = _match_teacher_user(item["examiner_name"])
        pub_dt = _parse_published_dt(item.get("published_str") or item.get("published_at_str", ""))

        sheet, _ = CTMarksSheet.objects.update_or_create(
            department=dept,
            session=session,
            course=course,
            defaults={
                "examiner": teacher_user,
                "examiner_name": item["examiner_name"],
                "exam_title": item["exam_title"],
                "full_marks": int(item.get("full_marks", 40)),
                "status": CTMarksSheet.Status.PUBLISHED,
                "published_at": pub_dt,
                "was_edited_after_publish": False,
            },
        )
        # Preserve original published_at and updated_at cleanly
        CTMarksSheet.objects.filter(pk=sheet.pk).update(published_at=pub_dt, updated_at=pub_dt)
        sheet_count += 1
        if teacher_user:
            linked_teachers.append(f"{course.code} -> {teacher_user.full_name} ({teacher_user.username})")

        for idx, row in enumerate(item["entries"], start=1):
            sid = row["student_id"].upper()
            cp = None if row["class_participation"] is None else Decimal(str(row["class_participation"]))
            ct = None if row["ct_hw_assignment"] is None else Decimal(str(row["ct_hw_assignment"]))
            CTMarkEntry.objects.update_or_create(
                sheet=sheet,
                student_id=sid,
                defaults={
                    "student_name": row["student_name"],
                    "is_readmission": bool(row.get("is_readmission", not sid.startswith("CE24"))),
                    "display_order": row.get("sl", idx),
                    "class_participation": cp,
                    "ct_hw_assignment": ct,
                    "remarks": row.get("remarks", ""),
                },
            )
            entry_count += 1

    return {"sheets": sheet_count, "entries": entry_count, "linked_teachers": linked_teachers}
