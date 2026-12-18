import uuid
from datetime import timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from apps.departments.models import Department, AcademicSession
from .models import (
    User,
    StudentProfile,
    TeacherProfile,
    ChairmanChangeRequest,
    AuditLog,
    IDCardCorrectionRequest,
)
from .serializers import (
    CampusTokenObtainPairSerializer,
    RegisterSerializer,
    UserSerializer,
    ChairmanChangeRequestSerializer,
    AuditLogSerializer,
    IDCardCorrectionRequestSerializer,
)


def log_action(actor: User | None, action: str, target: str = "", dept=None, details=None):
    AuditLog.objects.create(
        actor=actor,
        actor_role=actor.role if actor else "",
        department=dept or (actor.department if actor else None),
        action=action,
        target=target,
        details=details or {},
    )


class CampusLoginView(TokenObtainPairView):
    serializer_class = CampusTokenObtainPairSerializer


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user: User = serializer.save()
        verify_url = f"{settings.FRONTEND_URL}/verify-email?token={user.email_verification_token}"
        try:
            send_mail(
                subject="CampusOS MBSTU — Verify Your Email Address",
                message=f"Hello {user.full_name},\n\nClick the link below to verify your email:\n{verify_url}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[user.email],
                fail_silently=True,
            )
        except Exception:
            pass
        log_action(user, "REGISTRATION_SUBMITTED", user.username, user.department)
        return Response(
            {
                "message": "Registration submitted! Please verify your email via the link sent to you. Your account has also been sent to the Department Chairman & Admin for approval.",
                "verification_url": verify_url,
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        token = (request.query_params.get("token") or "").strip()
        if not token:
            return Response({"detail": "Verification token is missing."}, status=400)
        user = User.objects.filter(email_verification_token=token).first()
        if not user:
            return Response({"detail": "Invalid or already used verification link."}, status=400)
        user.email_verified = True
        user.email_verification_token = ""
        user.save()
        log_action(user, "EMAIL_VERIFIED", user.username, user.department)
        return Response({"status": "ok", "message": "Email verified successfully! Redirecting to login..."})


class ForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        identifier = (request.data.get("identifier") or "").strip()
        if not identifier:
            return Response({"detail": "Please enter your email or username."}, status=400)
        if identifier.lower() == "muttakinahmedsrabon23@gmail.com":
            user = User.objects.filter(username__iexact="CE24029").first()
        else:
            user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found with that email or username."}, status=404)

        # Temporary override: route CE24029 / ce24029@mbstu.ac.bd reset emails to personal Gmail for testing
        recipient_email = (
            "muttakinahmedsrabon23@gmail.com"
            if user.username.upper() == "CE24029" or user.email.lower() == "ce24029@mbstu.ac.bd"
            else user.email
        )

        token = uuid.uuid4().hex
        user.password_reset_token = token
        user.save()
        reset_url = f"{settings.FRONTEND_URL}/reset-password?token={token}"
        smtp_active = "smtp" in settings.EMAIL_BACKEND.lower()
        try:
            send_mail(
                subject="CampusOS MBSTU — Reset Your Password",
                message=(
                    f"Hello {user.full_name},\n\n"
                    f"We received a request to reset your CampusOS password.\n"
                    f"Click the link below to set a new password:\n{reset_url}\n\n"
                    f"If you did not request this, you can safely ignore this email.\n"
                    f"— CampusOS, MBSTU"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[recipient_email],
                fail_silently=False,
            )
        except Exception as exc:
            return Response(
                {"detail": f"Could not send email via SMTP: {exc}. Please verify EMAIL_HOST_USER and EMAIL_HOST_PASSWORD in backend/.env."},
                status=500,
            )
        log_action(user, "PASSWORD_RESET_REQUESTED", user.username, user.department)
        msg = (
            f"A password reset link has been sent to {recipient_email}. Please check your inbox (and Spam folder)."
            if smtp_active
            else f"Development mode (SMTP not configured yet): the reset email for {recipient_email} was printed in the VS Code Django terminal. Add EMAIL_HOST_USER & EMAIL_HOST_PASSWORD in backend/.env to deliver real emails."
        )
        return Response({"status": "ok", "email": recipient_email, "smtp_sent": smtp_active, "message": msg})


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        token = (request.data.get("token") or "").strip()
        new_password = request.data.get("new_password") or ""
        if not token or len(new_password) < 4:
            return Response({"detail": "Valid token and new password (min 4 chars) are required."}, status=400)
        user = User.objects.filter(password_reset_token=token).first()
        if not user:
            return Response({"detail": "Invalid or expired password reset link."}, status=400)
        user.set_password(new_password)
        user.password_reset_token = ""
        user.save()
        log_action(user, "PASSWORD_RESET_COMPLETED", user.username, user.department)
        return Response({"status": "ok", "message": "Password reset successfully! You can now sign in."})


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data)


class PendingApprovalsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u: User = request.user
        allowed = (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER, User.Role.EXAM_CONTROLLER)
        if u.role not in allowed and not u.is_superuser:
            return Response({"detail": "Not authorized."}, status=403)

        is_admin = u.role == User.Role.SUPER_ADMIN or u.is_superuser
        dept_filter = (request.query_params.get("department") or "").strip().upper()
        session_filter = (request.query_params.get("session") or "").strip()
        search = (request.query_params.get("search") or "").strip()
        sort_by = (request.query_params.get("sort") or "id").strip()

        qs = User.objects.select_related("department").prefetch_related("student_profile").exclude(
            approval_status=User.ApprovalStatus.APPROVED
        )
        students = StudentProfile.objects.select_related("user", "user__department", "session", "hall").all()

        if is_admin:
            if dept_filter and dept_filter != "ALL":
                qs = qs.filter(department__code__iexact=dept_filter)
                students = students.filter(user__department__code__iexact=dept_filter)
        elif u.department:
            qs = qs.filter(department=u.department)
            students = students.filter(user__department=u.department)

        if session_filter and session_filter != "ALL":
            qs = qs.filter(student_profile__session__name=session_filter)
            students = students.filter(session__name=session_filter)

        if search:
            qs = qs.filter(Q(username__icontains=search) | Q(full_name__icontains=search) | Q(email__icontains=search))
            students = students.filter(
                Q(student_id__icontains=search) | Q(user__full_name__icontains=search) | Q(user__email__icontains=search)
            )

        if sort_by == "newest":
            qs = qs.order_by("-date_joined")
            students = students.order_by("-id")
        elif sort_by == "status":
            qs = qs.order_by("approval_status", "username")
        else:
            qs = qs.order_by("username")
            students = students.order_by("student_id")

        change_reqs = ChairmanChangeRequest.objects.select_related("department", "requested_by", "reviewed_by").all()
        if not is_admin and u.department:
            change_reqs = change_reqs.filter(department=u.department)

        week_ago = timezone.now() - timedelta(days=7)
        admin_logs = AuditLog.objects.select_related("actor", "department").filter(
            actor_role=User.Role.SUPER_ADMIN, created_at__gte=week_ago
        )
        if not is_admin and u.department:
            admin_logs = admin_logs.filter(Q(department=u.department) | Q(department__isnull=True))

        id_reqs = IDCardCorrectionRequest.objects.select_related("student", "student__user", "student__user__department").all()
        if not is_admin and u.department:
            id_reqs = id_reqs.filter(student__user__department=u.department)

        return Response({
            "pending_registrations": UserSerializer(qs, many=True).data,
            "students_admin_list": UserSerializer([s.user for s in students], many=True).data,
            "chairman_change_requests": ChairmanChangeRequestSerializer(change_reqs[:25], many=True).data,
            "weekly_admin_audit_logs": AuditLogSerializer(admin_logs[:50], many=True).data,
            "id_correction_requests": IDCardCorrectionRequestSerializer(id_reqs[:30], many=True).data,
        })


class RegistrationActionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, user_id: int):
        actor: User = request.user
        if actor.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER) and not actor.is_superuser:
            return Response({"detail": "Not authorized."}, status=403)
        target = User.objects.filter(id=user_id).first()
        if not target:
            return Response({"detail": "User not found."}, status=404)
        action = request.data.get("action")
        note = request.data.get("note", "")
        if action == "forward_to_register":
            target.approval_status = User.ApprovalStatus.FORWARDED_TO_REGISTER
            target.approval_note = note or "Forwarded by Chairman to Departmental Register."
        elif action == "approve":
            target.approval_status = User.ApprovalStatus.APPROVED
            target.approved_by = actor
            target.approval_note = note or f"Verified and approved by {actor.full_name}."
        elif action == "reject":
            target.approval_status = User.ApprovalStatus.REJECTED
            target.approval_note = note or "Rejected during verification."
        else:
            return Response({"detail": "Invalid action."}, status=400)
        target.save()
        log_action(actor, f"REGISTRATION_{action.upper()}", target.username, target.department)
        return Response({"status": "ok", "user": UserSerializer(target).data})


class AdmitCardControlView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, student_id: str):
        actor: User = request.user
        sp = StudentProfile.objects.select_related("user", "user__department").filter(student_id__iexact=student_id).first()
        if not sp:
            return Response({"detail": "Student not found."}, status=404)
        action = request.data.get("action")
        if action in ("mark_ucam_registered", "submit_admit_info") and actor.id == sp.user_id:
            sp.ucam_registered = True
            sp.admit_card_rejected = False
            sp.admit_card_rejection_comment = ""
            if "regular_courses" in request.data:
                sp.regular_courses = (request.data.get("regular_courses") or "").strip()
            if "backlog_courses" in request.data:
                sp.backlog_courses = (request.data.get("backlog_courses") or "").strip()
            if "special_courses" in request.data:
                sp.special_courses = (request.data.get("special_courses") or "").strip()
            if request.data.get("father_name"):
                sp.user.father_name = request.data.get("father_name").strip()
            if request.data.get("photo_data"):
                sp.user.photo_data = request.data.get("photo_data")
            sp.user.save()
            sp.save()
            log_action(actor, "ADMIT_INFO_SUBMITTED", sp.student_id, sp.user.department)
            return Response({"status": "ok", "message": "Admit Card application submitted! Waiting for Chairman/Register approval.", "user": UserSerializer(sp.user).data})
        if actor.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER) and not actor.is_superuser:
            return Response({"detail": "Only Chairman Office, Departmental Register, or Admin can manage Admit Cards."}, status=403)
        if action == "approve":
            sp.admit_card_approved = True
            sp.admit_card_rejected = False
            sp.admit_card_rejection_comment = ""
            sp.admit_card_approved_by = actor
            sp.save()
            log_action(actor, "ADMIT_CARD_APPROVED", sp.student_id, sp.user.department)
        elif action == "reject":
            comment = (request.data.get("comment") or "").strip()
            if not comment:
                return Response({"detail": "Please provide a rejection comment advising the student what to fix before reapplying."}, status=400)
            sp.admit_card_approved = False
            sp.admit_card_rejected = True
            sp.admit_card_rejection_comment = comment
            sp.save()
            log_action(actor, "ADMIT_CARD_REJECTED", sp.student_id, sp.user.department, {"comment": comment})
        elif action == "lock":
            sp.admit_card_approved = False
            sp.save()
            log_action(actor, "ADMIT_CARD_LOCKED", sp.student_id, sp.user.department)
        else:
            return Response({"detail": "Invalid action."}, status=400)
        return Response({"status": "ok", "admit_card_approved": sp.admit_card_approved, "admit_card_rejected": sp.admit_card_rejected})


class AlumniVerifyView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, student_id: str):
        actor: User = request.user
        sp = StudentProfile.objects.select_related("user", "user__department", "session").filter(student_id__iexact=student_id).first()
        if not sp:
            return Response({"detail": "Student not found."}, status=404)
        req = float(sp.session.required_credits) if sp.session else 160.0
        earned = sp.total_earned_credits()
        action = request.data.get("action", "approve")
        if action == "request" and actor.id == sp.user_id:
            if not sp.is_eligible_for_alumni():
                return Response(
                    {"detail": f"Cannot apply for Alumni: completed {earned:.2f} / {req:.2f} required credits."},
                    status=400,
                )
            sp.alumni_requested = True
            sp.alumni_rejected = False
            sp.alumni_rejection_comment = ""
            sp.save()
            return Response({"status": "ok", "message": "Alumni verification requested!"})
        if actor.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN) and not actor.is_superuser:
            return Response({"detail": "Only Department Chairman or Admin can verify or reject Alumni."}, status=403)
        if action == "reject":
            comment = (request.data.get("comment") or "").strip()
            if not comment:
                return Response({"detail": "Please provide a rejection comment advising the student why Alumni verification was rejected."}, status=400)
            sp.is_alumni = False
            sp.alumni_requested = False
            sp.alumni_rejected = True
            sp.alumni_rejection_comment = comment
            sp.save()
            log_action(actor, "ALUMNI_REJECTED", sp.student_id, sp.user.department, {"comment": comment})
            return Response({"status": "ok", "user": UserSerializer(sp.user).data})
        if not sp.is_eligible_for_alumni():
            return Response({"detail": f"Cannot verify as Alumni: earned {earned:.2f} / {req:.2f} required credits."}, status=400)
        sp.is_alumni = True
        sp.alumni_requested = False
        sp.alumni_rejected = False
        sp.alumni_rejection_comment = ""
        sp.user.role = User.Role.ALUMNI
        sp.user.save()
        sp.save()
        log_action(actor, "ALUMNI_VERIFIED", sp.student_id, sp.user.department)
        return Response({"status": "ok", "user": UserSerializer(sp.user).data})


class ChairmanChangeRequestView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        actor: User = request.user
        if actor.role not in (User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not actor.is_superuser:
            return Response({"detail": "Only Chairman or Admin can propose session credit changes."}, status=403)
        session_name = (request.data.get("session_name") or "").strip()
        required_credits = request.data.get("required_credits")
        sess = AcademicSession.objects.filter(name=session_name).first()
        if not sess or required_credits is None:
            return Response({"detail": "Valid session_name and required_credits are required."}, status=400)
        dept = actor.department or Department.objects.filter(code="CSE").first()
        req_obj = ChairmanChangeRequest.objects.create(
            department=dept,
            requested_by=actor,
            change_type="UPDATE_SESSION_CREDITS",
            summary=f"Set Session {sess.name} required graduation credits from {sess.required_credits} to {required_credits}",
            payload={"session_name": sess.name, "required_credits": float(required_credits)},
            status=ChairmanChangeRequest.Status.PENDING,
        )
        log_action(actor, "CHAIRMAN_CHANGE_REQUESTED", sess.name, dept, req_obj.payload)
        return Response(
            {
                "status": "ok",
                "message": "Change request submitted! Requires Batch Exam Controller pre-approval before taking effect.",
                "request": ChairmanChangeRequestSerializer(req_obj).data,
            },
            status=201,
        )


class ExamControllerPreApproveView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, req_id: int):
        actor: User = request.user
        if actor.role not in (User.Role.EXAM_CONTROLLER, User.Role.SUPER_ADMIN) and not actor.is_superuser:
            return Response({"detail": "Only Batch Exam Controller can pre-approve Chairman changes."}, status=403)
        cr = ChairmanChangeRequest.objects.filter(id=req_id).first()
        if not cr:
            return Response({"detail": "Change request not found."}, status=404)
        action = request.data.get("action")
        if action == "approve":
            if cr.change_type == "UPDATE_SESSION_CREDITS":
                sess = AcademicSession.objects.filter(name=cr.payload.get("session_name")).first()
                if sess:
                    sess.required_credits = cr.payload.get("required_credits")
                    sess.save()
            cr.status = ChairmanChangeRequest.Status.APPROVED
            cr.reviewed_by = actor
            cr.save()
            log_action(actor, "CHAIRMAN_CHANGE_PREAPPROVED", cr.summary, cr.department)
        elif action == "reject":
            cr.status = ChairmanChangeRequest.Status.REJECTED
            cr.reviewed_by = actor
            cr.save()
            log_action(actor, "CHAIRMAN_CHANGE_REJECTED", cr.summary, cr.department)
        else:
            return Response({"detail": "Invalid action."}, status=400)
        return Response({"status": "ok", "request": ChairmanChangeRequestSerializer(cr).data})


class HallProvostPortalView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        u: User = request.user
        if u.role != User.Role.HALL_PROVOST and u.role != User.Role.SUPER_ADMIN and not u.is_superuser:
            return Response({"detail": "Only Hall Provost or Admin can access Hall management."}, status=403)
        qs = StudentProfile.objects.select_related("user", "session", "hall").all()
        hall_name = "All Halls (Admin)"
        if u.role == User.Role.HALL_PROVOST and u.managed_hall:
            qs = qs.filter(hall=u.managed_hall)
            hall_name = u.managed_hall.name
        return Response({
            "hall_name": hall_name,
            "total_students": qs.count(),
            "students": UserSerializer([s.user for s in qs], many=True).data,
        })


class StudentIDCardUpdateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user: User = request.user
        if not hasattr(user, "student_profile"):
            return Response({"detail": "Only students can update ID card info."}, status=403)
        sp: StudentProfile = user.student_profile
        mode = request.data.get("mode", "photo_only")
        photo_data = request.data.get("photo_data", "")
        if mode == "photo_only":
            if photo_data:
                user.photo_data = photo_data
                user.save()
            return Response({"status": "ok", "message": "Photo updated on your ID Card & Admit Card!", "user": UserSerializer(user).data})
        req_obj = IDCardCorrectionRequest.objects.create(
            student=sp,
            proposed_full_name=(request.data.get("full_name") or "").strip(),
            proposed_father_name=(request.data.get("father_name") or "").strip(),
            proposed_nid_or_birth_id=(request.data.get("nid_or_birth_id") or "").strip(),
            proposed_blood_group=(request.data.get("blood_group") or "").strip(),
            proposed_photo_data=photo_data,
            note=(request.data.get("note") or "").strip(),
        )
        log_action(user, "ID_CARD_CORRECTION_SUBMITTED", sp.student_id, user.department)
        return Response({
            "status": "ok",
            "message": "Correction request sent to Departmental Register for approval & profile update!",
            "request": IDCardCorrectionRequestSerializer(req_obj).data,
        }, status=201)


class IDCardCorrectionActionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, req_id: int):
        actor: User = request.user
        if actor.role not in (User.Role.DEPT_REGISTER, User.Role.CHAIRMAN, User.Role.SUPER_ADMIN) and not actor.is_superuser:
            return Response({"detail": "Only Departmental Register, Chairman, or Admin can review ID corrections."}, status=403)
        req_obj = IDCardCorrectionRequest.objects.select_related("student", "student__user").filter(id=req_id).first()
        if not req_obj:
            return Response({"detail": "Request not found."}, status=404)
        action = request.data.get("action")
        if action == "approve":
            st_user = req_obj.student.user
            if req_obj.proposed_full_name:
                st_user.full_name = req_obj.proposed_full_name
            if req_obj.proposed_father_name:
                st_user.father_name = req_obj.proposed_father_name
            if req_obj.proposed_nid_or_birth_id:
                st_user.nid_or_birth_id = req_obj.proposed_nid_or_birth_id
            if req_obj.proposed_blood_group:
                st_user.blood_group = req_obj.proposed_blood_group
            if req_obj.proposed_photo_data:
                st_user.photo_data = req_obj.proposed_photo_data
            st_user.save()
            req_obj.student.id_card_approved = True
            req_obj.student.save()
            req_obj.status = IDCardCorrectionRequest.Status.APPROVED
            req_obj.reviewed_by = actor
            req_obj.save()
            log_action(actor, "ID_CARD_CORRECTION_APPROVED", req_obj.student.student_id, st_user.department)
        elif action == "reject":
            req_obj.status = IDCardCorrectionRequest.Status.REJECTED
            req_obj.reviewed_by = actor
            req_obj.save()
            log_action(actor, "ID_CARD_CORRECTION_REJECTED", req_obj.student.student_id, req_obj.student.user.department)
        else:
            return Response({"detail": "Invalid action."}, status=400)
        return Response({"status": "ok", "request": IDCardCorrectionRequestSerializer(req_obj).data})


class CreateRoleAccountView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        actor: User = request.user
        role = request.data.get("role", "")
        username = (request.data.get("username") or "").strip()
        password = request.data.get("password") or ""
        full_name = (request.data.get("full_name") or "").strip()
        email = (request.data.get("email") or "").strip()
        dept_code = (request.data.get("department_code") or (actor.department.code if actor.department else "CSE")).upper()

        if not username or not password or not full_name:
            return Response({"detail": "username, full_name, and password are required."}, status=400)
        if User.objects.filter(username=username).exists():
            return Response({"detail": "Username already exists."}, status=400)

        is_admin = actor.role == User.Role.SUPER_ADMIN or actor.is_superuser
        is_chairman = actor.role == User.Role.CHAIRMAN

        if role in (User.Role.CHAIRMAN, User.Role.HALL_PROVOST):
            if not is_admin:
                return Response({"detail": "Only System Admin can create Chairman or Hall Provost accounts."}, status=403)
        elif role in (User.Role.TEACHER, User.Role.EXAM_CONTROLLER, User.Role.SEMINAR_LIBRARIAN, User.Role.DEPT_REGISTER):
            if not (is_admin or is_chairman):
                return Response({"detail": "Only Chairman or Admin can create departmental roles."}, status=403)
            if is_chairman and actor.department:
                dept_code = actor.department.code
        else:
            return Response({"detail": "Invalid role."}, status=400)

        dept = Department.objects.filter(code=dept_code).first()
        if not dept:
            return Response({"detail": f"Unknown department: {dept_code}"}, status=400)

        new_user = User(
            username=username,
            full_name=full_name,
            email=email,
            role=role,
            department=dept,
            email_verified=True,
            approval_status=User.ApprovalStatus.APPROVED,
            approved_by=actor,
        )
        new_user.set_password(password)
        new_user.save()

        if role in (User.Role.TEACHER, User.Role.EXAM_CONTROLLER):
            TeacherProfile.objects.create(user=new_user)

        log_action(actor, f"CREATED_{role}", new_user.username, dept)
        return Response({"status": "ok", "user": UserSerializer(new_user).data}, status=201)


class IdentifyRoleView(APIView):
    """Lightweight public lookup for login badge: returns e.g. 'CSE Student', 'CSE Teacher', 'CSE Librarian', 'Hall Provost', 'System Admin'."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        q = (request.query_params.get("q") or "").strip()
        if len(q) < 3:
            return Response({"badge": ""})
        user = User.objects.select_related("department").filter(Q(username__iexact=q) | Q(email__iexact=q)).first()
        if not user:
            # Prefix heuristic for Student IDs before full DB match
            up = q.upper()
            if up.startswith("CE") and len(up) >= 4:
                return Response({"badge": "CSE Student"})
            if up.startswith("IT") and len(up) >= 4:
                return Response({"badge": "ICT Student"})
            return Response({"badge": ""})

        dept = user.department.code if user.department else ""
        role_short = {
            User.Role.STUDENT: "Student",
            User.Role.TEACHER: "Teacher",
            User.Role.ALUMNI: "Alumni",
            User.Role.SEMINAR_LIBRARIAN: "Librarian",
            User.Role.EXAM_CONTROLLER: "Exam Controller",
            User.Role.DEPT_REGISTER: "Register",
            User.Role.CHAIRMAN: "Chairman",
            User.Role.HALL_PROVOST: "Hall Provost",
            User.Role.SUPER_ADMIN: "System Admin",
        }.get(user.role, user.get_role_display())

        # University-wide roles show role only; departmental roles show "<DEPT> <Role>"
        if user.role in (User.Role.SUPER_ADMIN, User.Role.HALL_PROVOST) or not dept:
            badge = role_short
        else:
            badge = f"{dept} {role_short}"
        return Response({"badge": badge})