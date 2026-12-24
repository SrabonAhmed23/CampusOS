from django.core.management.base import BaseCommand
from apps.accounts.models import User, StudentProfile, TeacherProfile, AuditLog
from django.utils import timezone
from apps.departments.models import (
    Department, Program, AcademicSession, ResidentialHall,
    Course, CourseOffering, SemesterResult, CourseGrade, FacultyMember,
    BatchRoster, KnowledgeResource, CTMarksSheet, CTMarkEntry,
    ConsultationSlot, LibraryBookRequest, DepartmentNotice, PublishedResultRecord,
)
from apps.modules.models import ModuleRegistry


class Command(BaseCommand):
    help = "Seed MBSTU CSE department, official cse.mbstu.ac.bd faculty & Chairman, 7 Halls, role-scoped modules & accounts."

    def handle(self, *args, **options):
        cse, _ = Department.objects.update_or_create(
            code="CSE",
            defaults={"id_prefix": "CE", "name": "Computer Science and Engineering", "faculty": "Engineering", "is_active": True},
        )
        Department.objects.update_or_create(
            code="ICT",
            defaults={"id_prefix": "IT", "name": "Information and Communication Technology", "faculty": "Engineering", "is_active": False},
        )
        other_depts = [
            ("TE", "TE", "Textile Engineering", "Engineering"),
            ("ME", "ME", "Mechanical and Automotive Engineering", "Engineering"),
            ("CHEM", "CH", "Chemistry", "Science"),
            ("MATH", "MA", "Mathematics", "Science"),
            ("PHY", "PH", "Physics", "Science"),
            ("STAT", "ST", "Statistics", "Science"),
            ("ENG", "EN", "English", "Arts"),
        ]
        dept_map = {"CSE": cse}
        for dcode, dpfx, dname, dfac in other_depts:
            d_obj, _ = Department.objects.update_or_create(
                code=dcode, defaults={"id_prefix": dpfx, "name": dname, "faculty": dfac, "is_active": False}
            )
            dept_map[dcode] = d_obj

        # Real non-departmental MBSTU faculty from mbstu.ac.bd (for non-departmental CSE courses)
        non_dept_faculty = [
            ("CHEM", "Professor Dr. Mohammad Idrish Ali", "Professor & Chairman", "idrish.chem@mbstu.ac.bd", True),
            ("CHEM", "Professor Dr. Mohammad Khademul Islam", "Professor", "khademul.chem@mbstu.ac.bd", False),
            ("MATH", "Professor Dr. Mohammad Mokaddes Ali", "Professor & Chairman", "mokaddes.math@mbstu.ac.bd", True),
            ("ENG", "Professor Dr. Md. Anisur Rahman Anis", "Professor & Chairman", "anissimim@mbstu.ac.bd", True),
            ("PHY", "Professor Dr. Md. Masum Haider", "Professor & Chairman", "masum.phy@mbstu.ac.bd", True),
            ("PHY", "Professor Dr. Mir Md. Mozammal Hoque", "Professor", "mozammal.phy@mbstu.ac.bd", False),
        ]
        for dcode, fname, desig, femail, is_ch in non_dept_faculty:
            av = f"https://ui-avatars.com/api/?name={fname.replace(' ', '+')}&background=1e3a8a&color=fff&size=256&bold=true"
            FacultyMember.objects.update_or_create(
                department=dept_map[dcode],
                full_name=fname,
                defaults={"designation": desig, "email": femail, "photo_url": av, "is_chairman": is_ch, "display_order": 1 if is_ch else 2},
            )

        bsc, _ = Program.objects.get_or_create(
            department=cse,
            level=Program.Level.BSC,
            defaults={"name": "B.Sc. (Engg.) in Computer Science and Engineering"},
        )
        Program.objects.get_or_create(
            department=cse,
            level=Program.Level.MSC,
            defaults={"name": "M.Sc. (Engg.) in Computer Science and Engineering"},
        )

        sessions_data = [
            ("2024-25", "25", 160.00),
            ("2023-24", "24", 160.00),
            ("2022-23", "23", 160.00),
            ("2021-22", "22", 160.00),
            ("2020-21", "21", 145.00),
            ("2019-20", "20", 130.00),
        ]
        sessions = {}
        for s_name, s_code, req_cr in sessions_data:
            s_obj, _ = AcademicSession.objects.update_or_create(
                name=s_name, defaults={"short_code": s_code, "required_credits": req_cr}
            )
            sessions[s_name] = s_obj

        halls_data = [
            ("Jananeta Abdul Mannan Hall", "MALE", "", False),
            ("Alema Khatun Bhashani Hall", "FEMALE", "", False),
            ("Shaheed Osman Hadi Hall", "MALE", "https://sohh.mbstu.ac.bd/MBSTU-Halls/SignIn", True),
            ("Shahid Ziaur Rahman Hall", "MALE", "", False),
            ("Shahid Janoni Jahanara Imam Hall", "FEMALE", "", False),
            ("Shaheed Abrar Fahad Hall", "MALE", "", False),
            ("Begum Fazilatunnessa Zoha Hall", "FEMALE", "", False),
        ]
        halls = {}
        for h_name, h_gender, h_url, ext_active in halls_data:
            h_obj, _ = ResidentialHall.objects.update_or_create(
                name=h_name, defaults={"gender": h_gender, "portal_url": h_url, "is_external_active": ext_active}
            )
            halls[h_name] = h_obj

        # Official MBSTU CSE Faculty Roster from https://cse.mbstu.ac.bd/ (login via email + password: csembstu)
        cse_faculty = [
            ("Professor Dr. Mehedi Hasan Talukder", "Professor & Chairman", "mehedi@mbstu.ac.bd", "mehedi_cse", True, False, 1),
            ("Professor Dr. Mostofa Kamal Nasir", "Professor (Grade-1)", "mostofa@mbstu.ac.bd", "mostofa_cse", False, False, 2),
            ("Professor Dr. Mohammad Motiur Rahman", "Professor (Grade-1)", "motiur@mbstu.ac.bd", "motiur_cse", False, False, 3),
            ("Professor Dr. Md. Sazzad Hossain", "Professor", "sazzad@mbstu.ac.bd", "sazzad_cse", False, False, 4),
            ("Professor Dr. Mahbuba Begum", "Professor", "mahbuba@mbstu.ac.bd", "mahbuba_cse", False, False, 5),
            ("Mohammed Hadifur Rahman", "Associate Professor", "hadifur@mbstu.ac.bd", "hadifur_cse", False, False, 6),
            ("Md. Mosaddik Hasan", "Associate Professor", "mosaddik@mbstu.ac.bd", "mosaddik_cse", False, False, 7),
            ("Md. Mahfuz Reza", "Associate Professor", "mahfuz@mbstu.ac.bd", "mahfuz_cse", False, False, 8),
            ("A S M Delowar Hossain", "Associate Professor", "delowar@mbstu.ac.bd", "delowar_cse", False, False, 9),
            ("Lubna Yasmin Pinky", "Associate Professor", "lubna@mbstu.ac.bd", "lubna_cse", False, True, 10),
            ("Shisir Mia", "Assistant Professor", "shisir@mbstu.ac.bd", "shisir_cse", False, False, 11),
            ("Md. Mazder Rahman", "Assistant Professor", "mazder@mbstu.ac.bd", "mazder_cse", False, True, 12),
            ("Md. Belayet Ali", "Assistant Professor", "belayet@mbstu.ac.bd", "belayet_cse", False, True, 13),
            ("Md. Rashedul Hasan", "Assistant Professor", "rashedul@mbstu.ac.bd", "rashedul_cse", False, True, 14),
            ("Md. Mezbahul Islam", "Assistant Professor", "mezbahul@mbstu.ac.bd", "mezbahul_cse", False, True, 15),
            ("Mohd. Sultan Ahammad", "Assistant Professor", "sultan@mbstu.ac.bd", "sultan_cse", False, True, 16),
            ("Dr. Md. Asaduzzaman", "Lecturer", "asaduzzaman@mbstu.ac.bd", "asaduzzaman_cse", False, True, 17),
            ("A.K.M. Kamrul Islam", "Lecturer", "kamrul@mbstu.ac.bd", "kamrul_cse", False, True, 18),
            ("Rahmina Rubaiat", "Lecturer", "rahmina@mbstu.ac.bd", "rahmina_cse", False, True, 19),
        ]
        for fname, desig, femail, funame, is_ch, leave, order in cse_faculty:
            avatar_url = f"https://ui-avatars.com/api/?name={fname.replace(' ', '+')}&background=0B1650&color=fff&size=256&bold=true"
            FacultyMember.objects.update_or_create(
                department=cse,
                full_name=fname,
                defaults={
                    "designation": desig,
                    "email": femail,
                    "photo_url": avatar_url,
                    "is_chairman": is_ch,
                    "on_leave": leave,
                    "display_order": order,
                },
            )
            tu, _ = User.objects.update_or_create(
                username=funame,
                defaults={
                    "email": femail,
                    "full_name": fname,
                    "role": User.Role.CHAIRMAN if is_ch else User.Role.TEACHER,
                    "department": cse,
                    "photo_data": avatar_url,
                    "email_verified": True,
                    "approval_status": User.ApprovalStatus.APPROVED,
                },
            )
            tu.set_password("csembstu")
            tu.save()
            TeacherProfile.objects.update_or_create(user=tu, defaults={"designation": desig})

        # 1. Main System Admin (admin / admin)
        admin_user, _ = User.objects.update_or_create(
            username="admin",
            defaults={
                "email": "admin@mbstu.ac.bd",
                "full_name": "CampusOS System Admin",
                "role": User.Role.SUPER_ADMIN,
                "department": cse,
                "email_verified": True,
                "approval_status": User.ApprovalStatus.APPROVED,
                "is_staff": True,
                "is_superuser": True,
            },
        )
        admin_user.set_password("admin")
        admin_user.save()

        # 2. Six CSE Departmental Role Accounts + Hall Provost
        role_accounts = [
            ("CE24029", "ce24029@mbstu.ac.bd", "Muttakin Ahmed Srabon", "Mamun Ahmed", User.Role.STUDENT, None),
            ("cse_teacher1", "mahfuz.cse@mbstu.ac.bd", "Md. Mahfuz Reza", "", User.Role.TEACHER, None),
            ("cse_librarian1", "seminarlib.cse@mbstu.ac.bd", "CSE Seminar Librarian", "", User.Role.SEMINAR_LIBRARIAN, None),
            ("cse_examctrl_2324", "hadifur.cse@mbstu.ac.bd", "Mohammed Hadifur Rahman (Exam Controller 2023-24)", "", User.Role.EXAM_CONTROLLER, None),
            ("CSEDeptRegister1", "register1.cse@mbstu.ac.bd", "CSE Departmental Register 1", "", User.Role.DEPT_REGISTER, None),
            ("cse_chairman", "chairman.cse@mbstu.ac.bd", "Professor Dr. Mehedi Hasan Talukder", "", User.Role.CHAIRMAN, None),
            ("hall_provost_jamh", "provost.jamh@mbstu.ac.bd", "Provost, Jananeta Abdul Mannan Hall", "", User.Role.HALL_PROVOST, halls["Jananeta Abdul Mannan Hall"]),
        ]
        users = {}
        for uname, email, fname, father, role, m_hall in role_accounts:
            u, _ = User.objects.update_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "full_name": fname,
                    "father_name": father,
                    "role": role,
                    "department": cse,
                    "managed_hall": m_hall,
                    "email_verified": True,
                    "approval_status": User.ApprovalStatus.APPROVED,
                    "nid_or_birth_id": "6924830414" if uname == "CE24029" else "",
                    "blood_group": "AB (+ve)" if uname == "CE24029" else "",
                },
            )
            u.set_password("campus123")
            u.save()
            users[uname] = u

        sp, _ = StudentProfile.objects.update_or_create(
            user=users["CE24029"],
            defaults={
                "student_id": "CE24029",
                "program": bsc,
                "session": sessions["2023-24"],
                "hall": halls["Jananeta Abdul Mannan Hall"],
                "is_residential": False,
                "valid_till": "June 2030",
                "section": "A",
                "ucam_registered": True,
                "admit_card_approved": False,
            },
        )

        TeacherProfile.objects.update_or_create(
            user=users["cse_teacher1"], defaults={"designation": "Associate Professor", "room_no": "CSE-402"}
        )
        TeacherProfile.objects.update_or_create(
            user=users["cse_examctrl_2324"],
            defaults={
                "designation": "Associate Professor & Batch Exam Controller",
                "room_no": "CSE-305",
                "exam_controller_session": sessions["2023-24"],
            },
        )

        if not sp.semester_results.exists():
            r1 = SemesterResult.objects.create(
                student=sp,
                serial_no="GS CE24029 1Y1S",
                semester_code="1Y1S",
                exam_title="1st Year 1st Semester B.Sc. (Engg.) Final Examination 2024",
                held_in="February - March 2025",
                is_backlog=False,
                gpa=3.95,
                cgpa=3.95,
                credits_taken=19.75,
                credits_earned=17.75,
                publication_date="26.08.2025",
                issue_date="15.09.2025",
            )
            r1_courses = [
                ("CSE1101", "Computer Basics & Programming Fundamentals", "Professor Dr. Mehedi Hasan Talukder", 3.00, "A+", 4.00, "Passed"),
                ("CSE1102", "Computer Basics & Programming Fundamentals Lab", "Md. Mahfuz Reza", 1.50, "A+", 4.00, "Passed"),
                ("CSE1103", "Electrical Circuit Analysis", "Mohammed Hadifur Rahman", 3.00, "A+", 4.00, "Passed"),
                ("CSE1104", "Electrical Circuit Analysis Lab", "Mohammed Hadifur Rahman", 0.75, "A", 3.75, "Passed"),
                ("CSE1105", "Discrete and Concrete Mathematics", "Professor Dr. Mohammad Motiur Rahman", 3.00, "A+", 4.00, "Passed"),
                ("CSE1107", "Differential Calculus and Coordinates Geometry", "A S M Delowar Hossain", 3.00, "A+", 4.00, "Passed"),
                ("CSE1109", "Chemistry", "Shisir Mia", 2.00, "F", 0.00, "Failed"),
                ("CSE1111", "English", "Lubna Yasmin Pinky", 3.00, "A", 3.75, "Passed"),
                ("CSE1113", "Viva-Voce", "Dept. Examination Board", 0.50, "A+", 4.00, "Passed"),
            ]
            for code, title, tname, cr, lg, gp, st in r1_courses:
                CourseGrade.objects.create(
                    semester_result=r1, course_code=code, course_title=title,
                    teacher_name=tname, credit=cr, letter_grade=lg, grade_point=gp, status=st,
                )

            r1_bl = SemesterResult.objects.create(
                student=sp,
                serial_no="GS CE24029 1Y1S BL",
                semester_code="1Y1S BL",
                exam_title="1st Year 1st Semester B.Sc. (Engg.) Final Examination 2025 (Backlog)",
                held_in="January - February 2026",
                is_backlog=True,
                gpa=3.25,
                cgpa=3.91,
                credits_taken=2.00,
                credits_earned=2.00,
                publication_date="22.06.2026",
                issue_date="05.07.2026",
            )
            CourseGrade.objects.create(
                semester_result=r1_bl,
                course_code="CSE1109",
                course_title="Chemistry",
                teacher_name="Shisir Mia",
                credit=2.00,
                letter_grade="B+",
                grade_point=3.25,
                status="Backlog Cleared",
            )

        # Sample weekly Admin audit log so Chairman can immediately see the Weekly Recheck Log
        if not AuditLog.objects.filter(actor_role=User.Role.SUPER_ADMIN).exists():
            AuditLog.objects.create(
                actor=admin_user,
                actor_role=User.Role.SUPER_ADMIN,
                department=cse,
                action="SYSTEM_SEEDED_CSE_ROSTER",
                target="CSE Department (19 Faculty Members)",
                details={"note": "Seeded official cse.mbstu.ac.bd roster & sessions"},
            )

        # Strictly Role-Scoped Module Registry
        modules = [
            ("profile", "My Academic Profile, E-Marksheet & Admit Card", "MBSTU Grade Sheets, Backlog sheets, Admit Card & Temporary ID Card", "ACTIVE", "STUDENT,ALUMNI", True, 1),
            ("faculty", "CSE Faculty & Chairman Directory", "Official MBSTU CSE Professors, Associate/Assistant Professors & Lecturers", "ACTIVE", "ALL", True, 2),
            ("halls", "MBSTU Residential Halls & Meal Token (7 Halls)", "Directory of 7 MBSTU halls, Hall & Meal Token portals (Shaheed Osman Hadi Hall live)", "ACTIVE", "STUDENT,ALUMNI,HALL_PROVOST,CHAIRMAN,SUPER_ADMIN", True, 3),
            ("approvals", "Approvals, Governance & Role Management", "Filter by Dept/Session/ID, Admit Cards, Session Credits, Weekly Admin Log & Pre-Approvals", "ACTIVE", "SUPER_ADMIN,CHAIRMAN,REGISTRAR,EXAM_CONTROLLER", True, 4),
            ("hall_portal", "Hall Provost Management Portal", "Manage residential & non-residential students inside your Hall", "ACTIVE", "HALL_PROVOST,SUPER_ADMIN", True, 5),
            ("copilot", "Campus Copilot (Agentic AI)", "Role-aware AI assistant connected to Django permissions", "ACTIVE", "ALL", True, 6),
            ("notices", "Targeted Notice Board", "Role/BSc/MSc/Session-filtered department notices", "IN_PROGRESS", "SUPER_ADMIN", True, 10),
            ("classroom", "Smart Classroom", "Auto-created classes, AI turn-in summary & copy check", "IN_PROGRESS", "SUPER_ADMIN", True, 11),
            ("marks", "Marks & Publish Workflow", "Draft -> Explicit Publish -> Notify + Register queue", "IN_PROGRESS", "SUPER_ADMIN", True, 12),
            ("knowledge", "Central Knowledge Hub", "PYQs, Senior Notes, Slides, Who-Taught-What timeline", "IN_PROGRESS", "SUPER_ADMIN", True, 13),
            ("seminar_library", "CSE Seminar Library", "Live book counts, issue/return & unavailable book requests", "IN_PROGRESS", "SUPER_ADMIN", True, 14),
            ("central_library", "Central Library", "University-wide central library integration", "COMING_SOON", "ALL", False, 20),
            
            ("transport", "Campus Transport (MBSTU Wheels)", "Official MBSTU Wheels bus & transport sign-in portal", "ACTIVE", "ALL", True, 7),
            ("other_depts", "Other Departments (ICT, TE, BBA...)", "Multi-department expansion modules", "COMING_SOON", "SUPER_ADMIN", False, 23),
        ]
        for code, name, desc, status, roles, enabled, order in modules:
            ModuleRegistry.objects.update_or_create(
                code=code,
                defaults={
                    "name": name, "description": desc, "status": status,
                    "allowed_roles": roles, "is_enabled": enabled, "display_order": order,
                },
            )

        CourseGrade.objects.filter(course_code='CSE1109').update(teacher_name='Professor Dr. Mohammad Idrish Ali', teacher_department='Department of Chemistry', is_non_departmental=True)
        CourseGrade.objects.filter(course_code='CSE1107').update(teacher_name='Professor Dr. Mohammad Mokaddes Ali', teacher_department='Department of Mathematics', is_non_departmental=True)
        CourseGrade.objects.filter(course_code='CSE1111').update(teacher_name='Professor Dr. Md. Anisur Rahman Anis', teacher_department='Department of English', is_non_departmental=True)
        ModuleRegistry.objects.filter(code='hall_token').delete()

        # Official MBSTU CSE Undergraduate Syllabus (1Y1S - 3Y2S, 65 Courses)
        official_cse_courses = [
            # 1st Year 1st Semester (19.75 Credits)
            ("1Y1S", "CSE1101", "Computer Basics & Programming Fundamentals", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1102", "Computer Basics & Programming Fundamentals Lab", 1.50, "Lab", 0.00, 3.00, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1103", "Electrical Circuit Analysis", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1104", "Electrical Circuit Analysis Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1105", "Discrete and Concrete Mathematics", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1107", "Differential Calculus and Coordinates Geometry", 3.00, "Theory", 3.00, 0.00, "", "Department of Mathematics"),
            ("1Y1S", "CSE1109", "Chemistry", 2.00, "Theory", 2.00, 0.00, "", "Department of Chemistry"),
            ("1Y1S", "CSE1111", "English", 3.00, "Theory", 3.00, 0.00, "", "Department of English"),
            ("1Y1S", "CSE1113", "Viva-Voce", 0.50, "Viva-Voce", 0.00, 0.00, "", "Computer Science and Engineering"),
            ("1Y1S", "CSE1880", "Bhashani Studies", 0.00, "Theory", 2.00, 0.00, "", "University General Studies"),
            # 1st Year 2nd Semester (22.00 Credits)
            ("1Y2S", "CSE1201", "Electronic Devices and Circuits", 3.00, "Theory", 3.00, 0.00, "CSE1103", "Computer Science and Engineering"),
            ("1Y2S", "CSE1202", "Electronic Devices and Circuits Lab", 0.75, "Lab", 0.00, 1.50, "CSE1104", "Computer Science and Engineering"),
            ("1Y2S", "CSE1203", "Structured Programming", 3.00, "Theory", 3.00, 0.00, "CSE1102", "Computer Science and Engineering"),
            ("1Y2S", "CSE1204", "Structured Programming Lab", 1.50, "Lab", 0.00, 3.00, "CSE1102", "Computer Science and Engineering"),
            ("1Y2S", "CSE1205", "Digital Electronics and Pulse Techniques", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("1Y2S", "CSE1206", "Digital Electronics and Pulse Techniques Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("1Y2S", "CSE1207", "Physics", 3.00, "Theory", 3.00, 0.00, "", "Department of Physics"),
            ("1Y2S", "CSE1208", "Physics Lab", 0.75, "Lab", 0.00, 1.50, "", "Department of Physics"),
            ("1Y2S", "CSE1209", "Statistics", 2.00, "Theory", 2.00, 0.00, "", "Department of Statistics"),
            ("1Y2S", "CSE1211", "Integral Calculus, Differential Equations, Series Solution", 3.00, "Theory", 3.00, 0.00, "CSE1107", "Department of Mathematics"),
            ("1Y2S", "CSE1214", "Engineering Drawing", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("1Y2S", "CSE1215", "Viva-Voce", 0.50, "Viva-Voce", 0.00, 0.00, "", "Computer Science and Engineering"),
            # 2nd Year 1st Semester (19.75 Credits)
            ("2Y1S", "CSE2101", "Object Oriented Programming", 3.00, "Theory", 3.00, 0.00, "CSE1101, CSE1203", "Computer Science and Engineering"),
            ("2Y1S", "CSE2102", "Object Oriented Programming Lab", 1.50, "Lab", 0.00, 3.00, "CSE1102, CSE1204", "Computer Science and Engineering"),
            ("2Y1S", "CSE2103", "Data Structures and Algorithms", 3.00, "Theory", 3.00, 0.00, "CSE1101, CSE1203", "Computer Science and Engineering"),
            ("2Y1S", "CSE2104", "Data Structures and Algorithms Lab", 1.50, "Lab", 0.00, 3.00, "CSE1102, CSE1204", "Computer Science and Engineering"),
            ("2Y1S", "CSE2105", "Computer Organization and Architecture", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("2Y1S", "CSE2107", "Matrix and Linear Algebra", 3.00, "Theory", 3.00, 0.00, "CSE1105, CSE1211", "Department of Mathematics"),
            ("2Y1S", "CSE2109", "Option I (Sociology & Economics / Governance & Leadership / Bangladesh Studies)", 2.00, "Theory", 2.00, 0.00, "", "Humanities & Social Sciences"),
            ("2Y1S", "CSE2111", "Financial and Managerial Accounting", 2.00, "Theory", 2.00, 0.00, "", "Business Administration"),
            ("2Y1S", "CSE2114", "Software Development Project-I & Industrial Tour", 0.75, "Project", 0.00, 1.50, "CSE1203", "Computer Science and Engineering"),
            # 2nd Year 2nd Semester (22.75 Credits)
            ("2Y2S", "CSE2201", "Algorithm Design & Analysis", 3.00, "Theory", 3.00, 0.00, "CSE1203, CSE2103", "Computer Science and Engineering"),
            ("2Y2S", "CSE2202", "Algorithm Design & Analysis Lab", 1.50, "Lab", 0.00, 3.00, "CSE1204, CSE2104", "Computer Science and Engineering"),
            ("2Y2S", "CSE2203", "Database Management Systems", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2204", "Database Management Systems Lab", 1.50, "Lab", 0.00, 3.00, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2205", "Object Oriented Analysis and Design", 2.00, "Theory", 2.00, 0.00, "CSE2101", "Computer Science and Engineering"),
            ("2Y2S", "CSE2206", "Object Oriented Analysis and Design Lab", 0.75, "Lab", 0.00, 1.50, "CSE2102", "Computer Science and Engineering"),
            ("2Y2S", "CSE2207", "Microprocessor and Interfacing", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2208", "Assembly Language and Interfacing Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2209", "Data and Communication Engineering", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2210", "Data and Communication Engineering Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("2Y2S", "CSE2211", "Fourier Analysis, Laplace Transforms and Complex Variable", 3.00, "Theory", 3.00, 0.00, "", "Department of Mathematics"),
            ("2Y2S", "CSE2213", "Viva-Voce", 0.50, "Viva-Voce", 0.00, 0.00, "", "Computer Science and Engineering"),
            # 3rd Year 1st Semester (16.75 Credits)
            ("3Y1S", "CSE3101", "Operating Systems", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3102", "Operating Systems Lab", 0.75, "Lab", 0.00, 1.50, "CSE1203", "Computer Science and Engineering"),
            ("3Y1S", "CSE3103", "Computer Based Numerical Methods", 2.00, "Theory", 2.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3104", "Computer Based Numerical Methods Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3105", "Software Engineering", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3106", "Software Pattern Design Lab", 0.75, "Lab", 0.00, 1.50, "CSE2205", "Computer Science and Engineering"),
            ("3Y1S", "CSE3107", "Multimedia and Web Engineering", 2.00, "Theory", 2.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3108", "Multimedia and Web Engineering Lab I", 1.50, "Lab", 0.00, 3.00, "", "Computer Science and Engineering"),
            ("3Y1S", "CSE3112", "Relational Database Management Systems Lab", 0.75, "Lab", 0.00, 1.50, "CSE2203", "Computer Science and Engineering"),
            ("3Y1S", "CSE3114", "Java and Mobile Application Development Lab", 1.50, "Lab", 0.00, 3.00, "CSE2101", "Computer Science and Engineering"),
            ("3Y1S", "CSE3116", "Software Development Project-II & Industrial Tour", 0.75, "Project", 0.00, 1.50, "CSE2101", "Computer Science and Engineering"),
            # 3rd Year 2nd Semester (18.25 Credits)
            ("3Y2S", "CSE3201", "Compiler Design", 3.00, "Theory", 3.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y2S", "CSE3202", "Compiler Design Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("3Y2S", "CSE3203", "Computer Networks", 3.00, "Theory", 3.00, 0.00, "CSE2209", "Computer Science and Engineering"),
            ("3Y2S", "CSE3204", "Computer Networks Lab", 1.50, "Lab", 0.00, 3.00, "CSE2209", "Computer Science and Engineering"),
            ("3Y2S", "CSE3205", "Computer Graphics", 3.00, "Theory", 3.00, 0.00, "CSE2103, CSE2201", "Computer Science and Engineering"),
            ("3Y2S", "CSE3206", "Computer Graphics Lab", 0.75, "Lab", 0.00, 1.50, "CSE2103, CSE2201", "Computer Science and Engineering"),
            ("3Y2S", "CSE3207", "Human Computer Interaction", 2.00, "Theory", 2.00, 0.00, "", "Computer Science and Engineering"),
            ("3Y2S", "CSE3208", "Human Computer Interaction Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
            ("3Y2S", "CSE3210", "Multimedia & Web Engineering Lab II", 0.75, "Lab", 0.00, 1.50, "CSE3107", "Computer Science and Engineering"),
            ("3Y2S", "CSE3211", "Robotics", 2.00, "Theory", 2.00, 0.00, "CSE1203, CSE2207", "Computer Science and Engineering"),
            ("3Y2S", "CSE3216", "Visual Programming Lab", 0.75, "Lab", 0.00, 1.50, "", "Computer Science and Engineering"),
        ]
        for sem_code, c_code, c_title, c_cr, c_type, th_hr, lab_hr, prereq, off_dept in official_cse_courses:
            Course.objects.update_or_create(
                code=c_code,
                defaults={
                    "department": cse,
                    "title": c_title,
                    "credit": c_cr,
                    "semester_code": sem_code,
                    "course_type": c_type,
                    "theory_hours": th_hr,
                    "lab_hours": lab_hr,
                    "prerequisite": prereq,
                    "offering_department": off_dept,
                    "level": Program.Level.BSC,
                },
            )

        # Official 2023-24 Session (21st Batch) Student Roster — 61 Students (including 6 Re-Ad)
        roster_2023_24 = [
            ("CE24002", "Nur Mahmud Ul Alam Tasin", False),
            ("CE24003", "S M Taribul Islam", False),
            ("CE24004", "Avishek Saha Troy", False),
            ("CE24005", "Animesh Barua Mugdha", False),
            ("CE24006", "Yeahia", False),
            ("CE24007", "Apurbo Kumar Ghosh", False),
            ("CE24008", "Md. Tamrinul Islam", False),
            ("CE24009", "Fatama Akter", False),
            ("CE24010", "Somaiya Akter Cima", False),
            ("CE24011", "Md. Mynul Islam", False),
            ("CE24012", "Md. Salauddin Shanto", False),
            ("CE24013", "Md. Ahasan Alom Khan Nishan", False),
            ("CE24015", "Md. Sajid Rahman Sami", False),
            ("CE24016", "Saimon Sifat Sanim", False),
            ("CE24017", "Md. Nahidul Islam Nahid", False),
            ("CE24018", "Bishal Roy", False),
            ("CE24019", "Mojammell Haque Amit", False),
            ("CE24020", "Md. Kabir Hasan", False),
            ("CE24021", "Fuad Iquebal Razin", False),
            ("CE24022", "Musabbir Hossain Abir", False),
            ("CE24023", "Most. Tasnia Akter Rashni", False),
            ("CE24024", "Tahmidul Hoque Protik", False),
            ("CE24025", "Md. Shohabul Islam Mehon", False),
            ("CE24028", "Afnan Rahman Rafiu", False),
            ("CE24029", "Muttakin Ahmed Srabon", False),
            ("CE24030", "Sumaiya Akter", False),
            ("CE24031", "Md. Abu Taher Shekh", False),
            ("CE24032", "Tahmid Hasan", False),
            ("CE24033", "Md. Delowar Hossain", False),
            ("CE24034", "Md. Abu Saim", False),
            ("CE24035", "Khan M. Kaizer Newaz Rafat", False),
            ("CE24036", "Prosenjit Mittro Deep", False),
            ("CE24037", "Md. Raihan Habib", False),
            ("CE24038", "A.S.M. Firoz", False),
            ("CE24039", "Maria Farjana Ritu", False),
            ("CE24041", "Ashequl Islam Tofa", False),
            ("CE24042", "Subha Nawar Prionty", False),
            ("CE24043", "Joyonto Karmoker", False),
            ("CE24045", "Md. Sakibul Islam Shawon", False),
            ("CE24046", "Md. Rakibul Hasan", False),
            ("CE24047", "Rayhan Mashmum Khan Fahim", False),
            ("CE24048", "Md. Shakil Ahammed", False),
            ("CE24049", "Nitun Krishna Biswas", False),
            ("CE24050", "Md. Imran Hossain", False),
            ("CE24051", "Shozon Chakrabarti", False),
            ("CE24052", "Nuruzzaman Nayem", False),
            ("CE24053", "Priya Akter", False),
            ("CE24054", "Dhrubo Das", False),
            ("CE24055", "Shuvo Sarker", False),
            ("CE24056", "Tahabil Hasan Raduyan", False),
            ("CE24057", "S. M. Shahriar Kabir Shadid", False),
            ("CE24059", "Md. Abdullah", False),
            ("CE24060", "Sam Borang Mrong", False),
            ("CE24061", "Md. Sameer Husain", False),
            ("CE24062", "Ijaz Khan", False),
            ("CE23034", "Md. Ikram Sarker", True),
            ("CE23035", "Jannatun Naima Anika", True),
            ("CE23038", "Md. Abdus Sami", True),
            ("CE23049", "Md. Mahfujur Rahman", True),
            ("CE23052", "Nazat Billah", True),
            ("CE23057", "Jahid Hasan Sany", True),
        ]
        for idx, (sid, sname, is_read) in enumerate(roster_2023_24, start=1):
            BatchRoster.objects.update_or_create(
                department=cse,
                session=sessions["2023-24"],
                student_id=sid,
                defaults={"full_name": sname, "is_readmission": is_read, "display_order": idx},
            )

        # Real "Who Taught What" & Central Knowledge Hub Archive (indexed from D:\University Years)
        knowledge_seed = [
            # 1Y1S
            ("1Y1S", "CSE1101", "1Y1S Semester Questions (2017–2018)", "PYQ", "Professor Dr. Mehedi Hasan Talukder", "Dept. Archive", "17th–18th Batch", r"First Year\1-1\1st Yr, 1st Semester Questions\1.1 cse question (2018,2017).pdf", True),
            ("1Y1S", "CSE1101", "1Y1S Semester Questions (2019–2023)", "PYQ", "Professor Dr. Mehedi Hasan Talukder", "Dept. Archive", "19th–21st Batch", r"First Year\1-1\1st Yr, 1st Semester Questions\cse1.1(2023)question.pdf", True),
            ("1Y1S", "CSE1101", "CSE1101 Semester Question Solutions (18th–20th Batch)", "Senior Note", "Professor Dr. Mehedi Hasan Talukder", "Senior Archive", "18th–20th Batch", r"First Year\1-1\CSE1101-CSE1102\Semester Questions\Semester Questions 20,19,18 Batch Answers.pdf", True),
            ("1Y1S", "CSE1101", "1Y1S All CT Questions Bank (2023)", "CT Questions", "Professor Dr. Mehedi Hasan Talukder", "Dept. Archive", "20th Batch", r"First Year\1-1\1-1 CT Questions 2023.pdf", True),
            ("1Y1S", "CSE1103", "Introductory Circuit Analysis (14th Ed. Reference Book)", "Reference Book", "Mohammed Hadifur Rahman", "Dept. Archive", "21st Batch (2023-24)", r"First Year\1-1\CSE1103-CSE1104\introductory-circuit-analysis-14.pdf", True),
            ("1Y1S", "CSE1103", "2024 1Y1S Final Question — Electrical Circuit Analysis", "PYQ", "Mohammed Hadifur Rahman", "20th Batch", "20th Batch", r"First Year\1-1\Batch-20 Semester Question\2024 1.1 Semister Question - CSE1103.pdf", True),
            ("1Y1S", "CSE1105", "Discrete Mathematics — Lecture 01 Slides (1–22 Series)", "Lecture Slides", "Professor Dr. Mohammad Motiur Rahman", "Dept. Archive", "21st Batch (2023-24)", r"First Year\1-1\CSE1105\DM All Lectures\Lecture_01.pdf", True),
            ("1Y1S", "CSE1105", "2024 1Y1S Final Question — Discrete & Concrete Math", "PYQ", "Professor Dr. Mohammad Motiur Rahman", "20th Batch", "20th Batch", r"First Year\1-1\Batch-20 Semester Question\2024 1.1 Semister Question - CSE1105 .pdf", True),
            ("1Y1S", "CSE1107", "2024 1Y1S Final Question — Differential Calculus", "PYQ", "Professor Dr. Mohammad Mokaddes Ali", "20th Batch", "20th Batch", r"First Year\1-1\Batch-20 Semester Question\2024 1.1 Semister Question - CSE1107.pdf", True),
            ("1Y1S", "CSE1101", "1Y1S Official Class Routine (21st Batch)", "Cover Template", "CSE Department", "21st Batch", "21st Batch (2023-24)", r"First Year\1-1\1-1 Routine.jpg", True),
            # 1Y2S
            ("1Y2S", "CSE1201", "1Y2S Final Examination Routine", "Cover Template", "CSE Department", "21st Batch", "21st Batch (2023-24)", r"First Year\1-2\Routine of 1-2 exam.jpg", True),
            # 2Y1S
            ("2Y1S", "CSE2101", "2Y1S Merged Previous Year Questions (All Courses)", "PYQ", "CSE Faculty", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-1\2-1 By Hadi Vai, CSE20\PYQ - Merged - 2 - 1.pdf", True),
            ("2Y1S", "CSE2101", "2Y1S PYQ 2024 Complete Set", "PYQ", "CSE Faculty", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-1\2-1 By Hadi Vai, CSE20\2-1-PYQ2024.pdf", True),
            ("2Y1S", "CSE2101", "CSE2101 OOP — All Class Test Questions", "CT Questions", "Md. Mahfuz Reza", "Taha Vai (20th Batch)", "20th Batch", r"Second Year\2-1\2-1 By Taha Vai, CSE20\CSE2101-2nd yr 1st sem all CT.pdf", True),
            ("2Y1S", "CSE2101", "2Y1S Official Class Routine (21st Batch)", "Cover Template", "CSE Department", "21st Batch", "21st Batch (2023-24)", r"Second Year\2-1\2-1 Class Routine of CSE21.jpeg", True),
            ("2Y1S", "CSE2103", "2Y1S Semester Final Exam Routine", "Cover Template", "CSE Department", "21st Batch", "21st Batch (2023-24)", r"Second Year\2-1\2-1 Semester Final Routine.pdf", True),
            # 2Y2S (Real Who-Taught-What from Hadi Vai & 21st Batch!)
            ("2Y2S", "CSE2201", "2Y2S CT & PYQ Archive (2024)", "PYQ", "Professor Dr. Md. Sazzad Hossain", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\CT-PYQ2024 (3).pdf", True),
            ("2Y2S", "CSE2203", "DBMS & DCE Combined Senior Study Sheet", "Senior Note", "Professor Dr. Mostofa Kamal Nasir", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\DCE2 and DBMS1.pdf", True),
            ("2Y2S", "CSE2207", "8086 Interrupts & Addressing Modes Lecture Sheet", "Lecture Slides", "Md. Mahfuz Reza", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\MI_ Lecture_Sheet_8086_Inturrupts.pdf", True),
            ("2Y2S", "CSE2207", "8051 Microcontroller & 8085 Pin Diagram Sheet", "Lecture Slides", "Md. Mahfuz Reza", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\MI_Lecture_Sheet_8051_Microcontroller.pdf", True),
            ("2Y2S", "CSE2207", "8257 DMA & 8259A Interrupt Controller Lecture Sheet", "Lecture Slides", "Md. Mahfuz Reza", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\MI_Lecture_Sheet_8257_DMA_Controller.pdf", True),
            ("2Y2S", "CSE2202", "2Y2S Previous Year Lab Final Questions", "Lab / Project", "CSE Lab Instructors", "Hadi Vai (20th Batch)", "20th Batch", r"Second Year\2-2\2-2 by Hadi Vai ( 20 Batch )\PY Lab Final Questions .pdf", True),
            ("2Y2S", "CSE2201", "2Y2S Official Class Routine & Lab Final Routine", "Cover Template", "CSE Department", "21st Batch", "21st Batch (2023-24)", r"Second Year\2-2\2-2 Class Routine.pdf", True),
            # 3Y1S
            ("3Y1S", "CSE3101", "Operating Systems (CSE3101) — Previous Year Questions", "PYQ", "Professor Dr. Mostofa Kamal Nasir", "Dept. Archive", "20th Batch", r"Third Year\3-1\PREVIOUS YEAR QUESTION\PYQ - OS.pdf", True),
            ("3Y1S", "CSE3103", "Computer Based Numerical Methods — Previous Year Questions", "PYQ", "Professor Dr. Mahbuba Begum", "Dept. Archive", "20th Batch", r"Third Year\3-1\PREVIOUS YEAR QUESTION\PYQ - CBNM.pdf", True),
            ("3Y1S", "CSE3105", "Software Engineering (CSE3105) — Previous Year Questions", "PYQ", "CSE Faculty", "Dept. Archive", "20th Batch", r"Third Year\3-1\PREVIOUS YEAR QUESTION\PYQ - SWE.pdf", True),
            ("3Y1S", "CSE3105", "Software Engineering — Main Textbook (PDF)", "Reference Book", "CSE Faculty", "Dept. Archive", "21st Batch (2023-24)", r"Third Year\3-1\CSE3105-06\SWE Main Book.pdf", True),
            ("3Y1S", "CSE3105", "Lecture 10 — Software Project Management & CPM", "Lecture Slides", "CSE Faculty", "Dept. Archive", "21st Batch (2023-24)", r"Third Year\3-1\CSE3105-06\Lecture_10 - Project Management_CPM.pdf", True),
            ("3Y1S", "CSE3107", "Multimedia & Web Engineering — Previous Year Questions", "PYQ", "Mohd. Sultan Ahammad", "Dept. Archive", "20th Batch", r"Third Year\3-1\PREVIOUS YEAR QUESTION\PYQ - MWE.pdf", True),
            ("3Y1S", "CSE3107", "MWE Lecture 01 — What Is Multimedia", "Lecture Slides", "Mohd. Sultan Ahammad", "Hadi Vai (20th Batch)", "20th Batch", r"Third Year\3-1\CSE3107-08\L1-What_Is_Multimedia.pdf", True),
            ("3Y1S", "CSE3107", "MWE Lecture 08 — React Fundamentals", "Lecture Slides", "Mohd. Sultan Ahammad", "Hadi Vai (20th Batch)", "20th Batch", r"Third Year\3-1\3-1 By Hadi Vai ( 20 Batch )\MWE---Sultan sir\MWE1\Lecture-8-1-React.pdf", True),
            ("3Y1S", "CSE3114", "Java & Mobile App Dev Lab — Official Experiment List", "Lab / Project", "Shisir Mia", "Dept. Archive", "21st Batch (2023-24)", r"Third Year\3-1\CSE3114\Experiement List By Sir.pdf", True),
            # 3Y2S
            ("3Y2S", "CSE3201", "3Y2S All CT Questions Archive (Abdul Jalil Tamjid)", "CT Questions", "CSE Faculty", "Sajib Vai (18th Batch)", "18th Batch", r"Third Year\3-2\3-2 By Sajib Vai, 18 Batch\All CT questions_Abdul Jalil Tamjid.pdf", True),
            ("3Y2S", "CSE3203", "3Y2S Class Test Collection (18th Batch)", "CT Questions", "CSE Faculty", "Sajib Vai (18th Batch)", "18th Batch", r"Third Year\3-2\3-2 By Sajib Vai, 18 Batch\CT-18.pdf", True),
            ("3Y2S", "CSE3201", "MBSTU CSE Official Assignment Cover Page (DOCX)", "Cover Template", "CSE Department", "Dept. Archive", "All Batches", r"Third Year\3-2\Assignment Cover Page.docx", True),
            ("3Y2S", "CSE3202", "MBSTU CSE Official Lab Report Cover Page (DOCX)", "Cover Template", "CSE Department", "Dept. Archive", "All Batches", r"Third Year\3-2\Lab Report Cover Page.docx", True),
        ]
        for sem_c, c_code, k_title, r_type, t_name, contrib, b_lbl, rel_p, ver in knowledge_seed:
            c_obj = Course.objects.filter(code=c_code).first()
            KnowledgeResource.objects.update_or_create(
                department=cse,
                course_code=c_code,
                title=k_title,
                defaults={
                    "course": c_obj,
                    "semester_code": sem_c,
                    "resource_type": r_type,
                    "teacher_name": t_name,
                    "contributor": contrib,
                    "batch_label": b_lbl,
                    "archive_rel_path": rel_p,
                    "is_verified": ver,
                },
            )

        # Ensure Knowledge Hub never exposes CT Marks sheets (only PYQs, Notes, Slides, CT Questions, Books)
        KnowledgeResource.objects.filter(title__icontains="CT Marks").delete()

        # Seed Official Published CT Marks for 2023-24 Session (CSE2205 — Shisir Mia) so Student Dashboard & Teacher POV work out of the box
        cse2205 = Course.objects.filter(code="CSE2205").first()
        shisir_user = User.objects.filter(username="shisir_cse").first()
        if cse2205:
            sheet_2205, _ = CTMarksSheet.objects.update_or_create(
                department=cse,
                session=sessions["2023-24"],
                course=cse2205,
                defaults={
                    "examiner": shisir_user,
                    "examiner_name": "Shisir Mia",
                    "exam_title": "2nd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025",
                    "full_marks": 40,
                    "status": CTMarksSheet.Status.PUBLISHED,
                    "published_at": timezone.now(),
                },
            )
            marks_2205 = [
                ("CE24002", "Nur Mahmud Ul Alam Tasin", False, 7, 24),
                ("CE24003", "S M Taribul Islam", False, 8, 23),
                ("CE24004", "Avishek Saha Troy", False, 7, 25),
                ("CE24005", "Animesh Barua Mugdha", False, 10, 24),
                ("CE24006", "Yeahia", False, 10, 26),
                ("CE24007", "Apurbo Kumar Ghosh", False, 8, 25),
                ("CE24008", "Md. Tamrinul Islam", False, 8, 24),
                ("CE24009", "Fatama Akter", False, 10, 24),
                ("CE24010", "Somaiya Akter Cima", False, 8, 25),
                ("CE24011", "Md. Mynul Islam", False, 7, 27),
                ("CE24012", "Md. Salauddin Shanto", False, 6, 24),
                ("CE24013", "Md. Ahasan Alom Khan Nishan", False, 9, 26),
                ("CE24015", "Md. Sajid Rahman Sami", False, 10, 25),
                ("CE24016", "Saimon Sifat Sanim", False, 9, 25),
                ("CE24017", "Md. Nahidul Islam Nahid", False, 9, 15),
                ("CE24018", "Bishal Roy", False, 10, 26),
                ("CE24019", "Mojammell Haque Amit", False, 7, 24),
                ("CE24020", "Md. Kabir Hasan", False, 8, 27),
                ("CE24021", "Fuad Iquebal Razin", False, 8, 24),
                ("CE24022", "Musabbir Hossain Abir", False, 10, 26),
                ("CE24023", "Most. Tasnia Akter Rashni", False, 10, 26),
                ("CE24024", "Tahmidul Hoque Protik", False, 9, 25),
                ("CE24025", "Md. Shohabul Islam Mehon", False, 8, 26),
                ("CE24028", "Afnan Rahman Rafiu", False, 8, 26),
                ("CE24029", "Muttakin Ahmed Srabon", False, 10, 25),
                ("CE24030", "Sumaiya Akter", False, 10, 25),
                ("CE24031", "Md. Abu Taher Shekh", False, 7, 24),
                ("CE24032", "Tahmid Hasan", False, 8, 24),
                ("CE24033", "Md. Delowar Hossain", False, 8, 24),
                ("CE24034", "Md. Abu Saim", False, 9, 24),
                ("CE24035", "Khan M. Kaizer Newaz Rafat", False, 7, 25),
                ("CE24036", "Prosenjit Mittro Deep", False, 8, 24),
                ("CE24037", "Md. Raihan Habib", False, 7, 25),
                ("CE24038", "A.S.M. Firoz", False, 8, 24),
                ("CE24039", "Maria Farjana Ritu", False, 10, 27),
                ("CE24041", "Ashequl Islam Tofa", False, 7, 24),
                ("CE24042", "Subha Nawar Prionty", False, 9, 26),
                ("CE24043", "Joyonto Karmoker", False, 9, 24),
                ("CE24045", "Md. Sakibul Islam Shawon", False, 8, 24),
                ("CE24046", "Md. Rakibul Hasan", False, 9, 25),
                ("CE24047", "Rayhan Mashmum Khan Fahim", False, 7, 24),
                ("CE24048", "Md. Shakil Ahammed", False, 8, 24),
                ("CE24049", "Nitun Krishna Biswas", False, 9, 25),
                ("CE24050", "Md. Imran Hossain", False, 9, 25),
                ("CE24051", "Shozon Chakrabarti", False, 8, 24),
                ("CE24052", "Nuruzzaman Nayem", False, 8, 25),
                ("CE24053", "Priya Akter", False, 10, 23),
                ("CE24054", "Dhrubo Das", False, 9, 24),
                ("CE24055", "Shuvo Sarker", False, 9, 25),
                ("CE24056", "Tahabil Hasan Raduyan", False, 9, 23),
                ("CE24057", "S. M. Shahriar Kabir Shadid", False, 9, 25),
                ("CE24059", "Md. Abdullah", False, 9, 26),
                ("CE24060", "Sam Borang Mrong", False, 8, 24),
                ("CE24061", "Md. Sameer Husain", False, 9, 25),
                ("CE24062", "Ijaz Khan", False, 8, 20),
                ("CE23034", "Md. Ikram Sarker", True, 7, 20),
                ("CE23035", "Jannatun Naima Anika", True, 10, 24),
                ("CE23038", "Md. Abdus Sami", True, 8, 25),
                ("CE23049", "Md. Mahfujur Rahman", True, 7, 20),
                ("CE23052", "Nazat Billah", True, 6, 0),
                ("CE23057", "Jahid Hasan Sany", True, 9, 24),
            ]
            for idx, (sid, sname, is_read, cp_val, ct_val) in enumerate(marks_2205, start=1):
                CTMarkEntry.objects.update_or_create(
                    sheet=sheet_2205,
                    student_id=sid,
                    defaults={
                        "student_name": sname,
                        "is_readmission": is_read,
                        "display_order": idx,
                        "class_participation": cp_val,
                        "ct_hw_assignment": ct_val,
                        "remarks": "",
                    },
                )

        # Seed Teacher Consultation Slots
        slot_seeds = [
            ("shisir_cse", "Sunday", "2:00 PM - 3:30 PM", "Room 338"),
            ("mahfuz_cse", "Monday", "2:00 PM - 3:30 PM", "SOFTWARE-LAB-01"),
            ("hadifur_cse", "Tuesday", "11:00 AM - 12:30 PM", "Room 339"),
            ("mehedi_cse", "Wednesday", "3:00 PM - 4:00 PM", "Chairman Office"),
        ]
        for uname, day_w, time_r, rm in slot_seeds:
            tu = User.objects.filter(username=uname).first()
            if tu:
                ConsultationSlot.objects.get_or_create(
                    department=cse,
                    teacher=tu,
                    day_of_week=day_w,
                    time_range=time_r,
                    defaults={"room": rm},
                )

        LibraryBookRequest.objects.get_or_create(
            department=cse,
            title="Designing Data-Intensive Applications — Martin Kleppmann",
            defaults={"base_votes": 14},
        )

        DepartmentNotice.objects.get_or_create(
            department=cse,
            title="2nd Year 2nd Semester Final Exam Form Fill-up (BSc)",
            defaults={
                "body": "All CSE BSc Session 2023-24 students must complete UCAM registration before 15 August.",
                "target_role": "STUDENT",
                "target_program": "BSc",
                "target_session": "2023-24",
                "posted_by_name": "CSE Departmental Register 1",
            },
        )
        DepartmentNotice.objects.get_or_create(
            department=cse,
            title="Department Academic Committee Meeting",
            defaults={
                "body": "All CSE faculty members are requested to attend the academic meeting in the Chairman's room at 11:00 AM.",
                "target_role": "TEACHER",
                "target_program": "All",
                "target_session": "All",
                "posted_by_name": "Professor Dr. Mehedi Hasan Talukder (Chairman)",
            },
        )

        # Load all 251 official MBSTU CSE 2023-24 Result Records (1Y1S, 1Y2S, 2Y1S — Regular & Cross-Session Backlog)
        import json
        from pathlib import Path
        from apps.departments.result_sync import sync_published_results_for_student

        res_json_path = Path(__file__).resolve().parents[3] / "departments" / "data" / "official_results_2023_24.json"
        if res_json_path.is_file():
            rows = json.loads(res_json_path.read_text(encoding="utf-8"))
            for row in rows:
                PublishedResultRecord.objects.update_or_create(
                    department=cse,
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
            for existing_sp in StudentProfile.objects.select_related("user").all():
                sync_published_results_for_student(existing_sp, notify=False)

        self.stdout.write(self.style.SUCCESS("Seeded MBSTU CSE Faculty (19), Official Syllabus (65 Courses), 2023-24 Roster (61 Students), 251 Official Results (1Y1S/1Y2S/2Y1S) & Consultations!"))