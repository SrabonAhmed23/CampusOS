"""Auto-creates Google Classroom-style Classrooms from official Teacher Allotment / Class Routine
and automatically notifies every assigned Teacher when the allotment notice is published!
"""
from collections import defaultdict
from apps.accounts.models import User
from .models import AcademicSession, Classroom, ClassroomPost, Course, Department, Notification
from .teacher_routine_data import COURSE_TITLES, RAW_ROUTINE_SLOTS, TEACHER_INITIAL_MATCHERS

SEMESTER_TO_SESSION = {
    "1Y1S": "2025-26",
    "2Y1S": "2024-25",
    "3Y1S": "2023-24",
    "4Y1S": "2022-23",
    "4Y2S": "2021-22",
}

THEMES = ["navy", "indigo", "emerald", "teal", "violet", "slate"]


def _find_teacher_by_initial(initial: str):
    keys = TEACHER_INITIAL_MATCHERS.get(initial, ())
    if not keys:
        return None
    teachers = User.objects.filter(role__in=[User.Role.TEACHER, User.Role.CHAIRMAN, User.Role.EXAM_CONTROLLER])
    for t in teachers:
        hay = f"{t.username} {t.full_name} {t.email}".lower()
        if any(k in hay for k in keys):
            return t
    return None


def sync_classrooms_from_allotment(notify_teachers: bool = True) -> dict:
    """Create/update a Classroom for every allotted course in the current running semesters and notify teachers."""
    dept = Department.objects.filter(code="CSE").first()
    if not dept:
        return {"created": 0, "updated": 0, "teachers_notified": 0}

    # Group slots by (semester_code, compact_course_code)
    grouped: dict[tuple[str, str], dict] = {}
    for day, time_range, _start, sem_code, raw_code, t_init, room in RAW_ROUTINE_SLOTS:
        compact_code = raw_code.replace("-", "").upper()
        key = (sem_code, compact_code)
        if key not in grouped:
            title, _cr = COURSE_TITLES.get(raw_code, (raw_code, "3.00"))
            grouped[key] = {
                "semester_code": sem_code,
                "course_code": compact_code,
                "course_title": title,
                "teacher_initial": t_init,
                "slots": [],
            }
        grouped[key]["slots"].append(f"{day[:3]} {time_range.split(' - ')[0]} ({room})")

    # Also ensure 3Y1S courses not in CSE-teacher routine (e.g. CSE3107/3108 AR) get classrooms too
    extra_allotments = [
        ("3Y1S", "CSE3107", "Multimedia and Web Engineering", "AR", ["Sat 1:45 PM (Room 338)", "Sun 1:45 PM (Room 338)"]),
        ("3Y1S", "CSE3108", "Multimedia and Web Engineering Lab", "AR", ["Sat 2:30 PM (Lab-03)", "Sun 2:30 PM (Lab-03)"]),
    ]
    for sem_code, ccode, ctitle, tinit, slots in extra_allotments:
        if (sem_code, ccode) not in grouped:
            grouped[(sem_code, ccode)] = {
                "semester_code": sem_code,
                "course_code": ccode,
                "course_title": ctitle,
                "teacher_initial": tinit,
                "slots": slots,
            }

    created_count = 0
    updated_count = 0
    teacher_courses_map: dict[int, tuple[User, list[str]]] = {}

    for idx, ((sem_code, ccode), info) in enumerate(sorted(grouped.items())):
        sess_name = SEMESTER_TO_SESSION.get(sem_code)
        if not sess_name:
            continue
        sess = AcademicSession.objects.filter(name=sess_name).first()
        if not sess:
            continue

        course_obj = Course.objects.filter(department=dept, code__iexact=ccode).first()
        teacher_user = _find_teacher_by_initial(info["teacher_initial"])
        teacher_name = teacher_user.full_name if teacher_user else ("Abdur Rakib" if info["teacher_initial"] == "AR" else info["teacher_initial"])
        schedule_summary = " · ".join(info["slots"][:3])
        join_code = f"{ccode[-4:]}{sess.short_code}".upper()
        theme = THEMES[idx % len(THEMES)]

        room, created = Classroom.objects.update_or_create(
            department=dept,
            session=sess,
            course_code=ccode,
            defaults={
                "course": course_obj,
                "course_title": course_obj.title if course_obj else info["course_title"],
                "semester_code": sem_code,
                "teacher": teacher_user,
                "teacher_name": teacher_name,
                "teacher_initial": info["teacher_initial"],
                "join_code": join_code,
                "theme_color": theme,
                "schedule_summary": schedule_summary,
                "is_active": True,
            },
        )
        if created:
            created_count += 1
            ClassroomPost.objects.create(
                classroom=room,
                author=teacher_user,
                author_name=teacher_name,
                post_type=ClassroomPost.PostType.ANNOUNCEMENT,
                title=f"Welcome to {room.course_code} — {room.course_title}",
                body=(
                    f"This classroom was automatically created from the official MBSTU CSE Teacher Allotment for {sess.batch_label} ({sess.name}). "
                    f"Class Schedule: {schedule_summary}. Lecture slides, assignments, and announcements will be posted here."
                ),
            )
        else:
            updated_count += 1

        if teacher_user:
            if teacher_user.id not in teacher_courses_map:
                teacher_courses_map[teacher_user.id] = (teacher_user, [])
            teacher_courses_map[teacher_user.id][1].append(f"{ccode} ({sem_code} · {sess.name})")

    notified_teachers = 0
    if notify_teachers:
        for _uid, (t_user, c_list) in teacher_courses_map.items():
            title = f"Teacher Allotment Published — {len(c_list)} Classroom(s) Ready"
            msg = f"Classrooms have been automatically created for your allotted courses: {', '.join(c_list)}. Open Smart Classroom to post slides & assignments."
            Notification.objects.create(
                recipient=t_user,
                title=title,
                message=msg,
                link="/classroom",
                category="CLASSROOM",
            )
            notified_teachers += 1

    return {
        "created": created_count,
        "updated": updated_count,
        "total_classrooms": created_count + updated_count,
        "teachers_notified": notified_teachers,
    }
