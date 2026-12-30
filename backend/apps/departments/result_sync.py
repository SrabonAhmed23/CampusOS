from datetime import date
from decimal import Decimal
from apps.departments.models import Course, CourseGrade, Notification, PhysicalMarksheetNotice, PublishedResultRecord, SemesterResult

NON_DEPT_DEFAULT_TEACHER = {
    "Department of Chemistry": "Professor Dr. Mohammad Idrish Ali",
    "Department of Mathematics": "Professor Dr. Mohammad Mokaddes Ali",
    "Department of English": "Professor Dr. Md. Anisur Rahman Anis",
    "Department of Physics": "Professor Dr. Md. Masum Haider",
    "Department of Statistics": "Department of Statistics Faculty",
}

SEM_ORDER = {"1Y1S": 1, "1Y2S": 2, "2Y1S": 3, "2Y2S": 4, "3Y1S": 5, "3Y2S": 6, "4Y1S": 7, "4Y2S": 8}


def recompute_running_cgpa(sp) -> list:
    """Recompute exact credit-weighted running CGPA across all Regular, Backlog & Special SemesterResults."""
    all_sems = list(sp.semester_results.all().order_by("id"))
    cum_pts = 0.0
    cum_cr = 0.0
    for sr in all_sems:
        cr_e = float(sr.credits_earned)
        gp = float(sr.gpa)
        if cr_e > 0:
            cum_pts += cr_e * gp
            cum_cr += cr_e
        if cum_cr > 0:
            new_cgpa = Decimal(str(round(cum_pts / cum_cr, 2)))
            if sr.cgpa != new_cgpa:
                sr.cgpa = new_cgpa
                sr.save(update_fields=["cgpa"])
    return all_sems


def sync_published_results_for_student(sp, notify: bool = False) -> int:
    """Sync all PublishedResultRecord entries matching sp.student_id into sp.semester_results.
    Works for BOTH currently registered students and newly registered students claiming historical results!
    """
    records = list(
        PublishedResultRecord.objects.filter(student_id__iexact=sp.student_id)
    )
    records.sort(key=lambda r: (SEM_ORDER.get(r.base_semester_code, 99), 1 if r.is_backlog else 0))

    synced_count = 0
    today_str = date.today().strftime("%d.%m.%Y")

    for rec in records:
        serial = f"GS {sp.student_id} {rec.semester_code}"
        existing = SemesterResult.objects.filter(
            student=sp,
            semester_code=rec.semester_code,
            is_backlog=rec.is_backlog,
        ).first()

        if existing:
            existing.exam_title = rec.exam_title
            existing.held_in = rec.held_in or existing.held_in
            existing.exam_session_name = getattr(rec, 'exam_session_name', '') or existing.exam_session_name
            existing.gpa = rec.gpa
            existing.credits_taken = rec.credits_taken
            existing.credits_earned = rec.credits_earned
            existing.publication_date = rec.publication_date or existing.publication_date
            existing.save()
            sem_res = existing
        else:
            sem_res = SemesterResult.objects.create(
                student=sp,
                serial_no=serial,
                semester_code=rec.semester_code,
                exam_title=rec.exam_title,
                held_in=rec.held_in or "2025",
                is_backlog=rec.is_backlog,
                exam_session_name=getattr(rec, 'exam_session_name', '') or "",
                gpa=rec.gpa,
                cgpa=rec.gpa,
                credits_taken=rec.credits_taken,
                credits_earned=rec.credits_earned,
                publication_date=rec.publication_date or today_str,
                issue_date=today_str,
            )

        # Populate per-course grades from official syllabus if not already detailed
        if not sem_res.course_grades.exists():
            lost_set = {c.strip().upper() for c in (rec.lost_courses or "").split(",") if c.strip()}
            sem_courses = list(
                Course.objects.filter(
                    department=rec.department,
                    semester_code=rec.base_semester_code,
                ).exclude(credit=Decimal("0.00")).order_by("code")
            )
            if rec.is_backlog:
                # For cross-session backlog entry, represent the cleared/appeared backlog credit block
                CourseGrade.objects.create(
                    semester_result=sem_res,
                    course_code=rec.lost_courses.split(",")[0].strip() if rec.lost_courses else f"{rec.base_semester_code}-BL",
                    course_title=f"Backlog Examination ({rec.base_semester_code})",
                    teacher_name="Dept. Examination Board",
                    teacher_department="Computer Science and Engineering",
                    is_non_departmental=False,
                    credit=rec.credits_taken,
                    letter_grade=rec.letter_grade,
                    grade_point=rec.gpa,
                    status="Backlog Cleared" if rec.credits_earned >= rec.credits_taken else "Failed",
                )
            else:
                for c in sem_courses:
                    is_failed = c.code.upper() in lost_set
                    is_non_dept = c.offering_department != "Computer Science and Engineering"
                    teacher_nm = NON_DEPT_DEFAULT_TEACHER.get(c.offering_department, "CSE Course Teacher")
                    CourseGrade.objects.create(
                        semester_result=sem_res,
                        course_code=c.code,
                        course_title=c.title,
                        teacher_name=teacher_nm,
                        teacher_department=c.offering_department,
                        is_non_departmental=is_non_dept,
                        credit=c.credit,
                        letter_grade="F" if is_failed else rec.letter_grade,
                        grade_point=Decimal("0.00") if is_failed else rec.gpa,
                        status="Failed" if is_failed else "Passed",
                    )

        synced_count += 1
        if notify:
            tag = "Backlog" if rec.is_backlog else "Regular"
            Notification.objects.create(
                recipient=sp.user,
                title=f"Result Published: {rec.semester_code} ({tag})",
                message=f"Your {rec.exam_title} result is published (GPA: {rec.gpa}, Earned: {rec.credits_earned}/{rec.credits_taken} Cr.).",
                link="/profile",
                category="RESULT",
            )

    # Recompute exact credit-weighted running CGPA across all semesters (Regular + Backlog + Special)
    all_sems = recompute_running_cgpa(sp)
    completed_regular_sems: list[str] = [sr.semester_code for sr in all_sems if not sr.is_backlog]

    # Notify student to share their notes, PYQs & slides for semesters whose results are published (deduplicated)
    for sem_code in dict.fromkeys(completed_regular_sems):
        prompt_title = f"Share Your {sem_code} Notes & PYQs with Juniors!"
        if not Notification.objects.filter(recipient=sp.user, title=prompt_title).exists():
            Notification.objects.create(
                recipient=sp.user,
                title=prompt_title,
                message=(
                    f"Your {sem_code} semester result is published! Help your juniors by uploading your "
                    f"{sem_code} notes, previous year questions, slides, or a ZIP bundle to the Central Knowledge Hub."
                ),
                link="/knowledge",
                category="CONTRIBUTION_PROMPT",
            )

    # Notify student if their exact Student ID is in any existing Physical Marksheet Collection Notice
    sid_upper = sp.student_id.strip().upper()
    for mn in PhysicalMarksheetNotice.objects.all():
        id_set = {str(x).strip().upper() for x in (mn.target_student_ids or [])}
        if sid_upper in id_set:
            mn_title = f"Physical Marksheet Ready: {mn.exam_title}"
            if not Notification.objects.filter(recipient=sp.user, title=mn_title).exists():
                Notification.objects.create(
                    recipient=sp.user,
                    title=mn_title,
                    message=f"Collect your original physical marksheet ({sid_upper}) from CSE Seminar Library. {mn.message}",
                    link="/library",
                    category="MARKSHEET",
                )

    return synced_count
