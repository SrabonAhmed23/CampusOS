import hmac
import logging
import secrets
import uuid
from .email_service import build_otp_email, build_password_reset_email, build_password_reset_otp_email, enqueue_email

logger = logging.getLogger(__name__)
from datetime import datetime, timedelta
from django.conf import settings
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from apps.departments.models import Course, Department, AcademicSession, Notification
from .security import validate_safe_data_uri
from .models import (
    User,
    StudentProfile,
    TeacherProfile,
    ChairmanChangeRequest,
    AuditLog,
    IDCardCorrectionRequest,
    normalize_blood_group,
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
    throttle_scope = "auth"

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200 and "access" in response.data:
            secure_flag = not settings.DEBUG
            response.set_cookie(
                key="campusos_access",
                value=response.data["access"],
                httponly=True,
                secure=secure_flag,
                samesite="Lax",
                max_age=6 * 3600,
                path="/",
            )
            if "refresh" in response.data:
                response.set_cookie(
                    key="campusos_refresh",
                    value=response.data["refresh"],
                    httponly=True,
                    secure=secure_flag,
                    samesite="Lax",
                    max_age=7 * 86400,
                    path="/",
                )
        return response


class CampusLogoutView(APIView):
    """Clears HttpOnly JWT cookies server-side on logout."""
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        response = Response({"status": "logged_out"})
        response.delete_cookie("campusos_access", path="/")
        response.delete_cookie("campusos_refresh", path="/")
        return response


OTP_EXPIRY_MINUTES = 5
# Progressive resend cooldown schedule (seconds) based on retry count:
# Initial send -> 30s, 1st resend -> 45s, 2nd -> 60s, 3rd -> 120s, 4th+ -> 300s
OTP_COOLDOWN_SCHEDULE = [30, 45, 60, 120, 300]


def _next_otp_cooldown_seconds(resend_count: int) -> int:
    idx = min(max(resend_count, 0), len(OTP_COOLDOWN_SCHEDULE) - 1)
    return OTP_COOLDOWN_SCHEDULE[idx]


def _generate_and_send_otp(user: User, is_resend: bool = False) -> dict:
    """Generate a 6-digit OTP (5-min expiry), store with progressive resend cooldown, and email via SMTP."""
    now = timezone.now()
    otp = f"{secrets.randbelow(900000) + 100000}"
    if is_resend:
        user.email_otp_resend_count = (user.email_otp_resend_count or 0) + 1
    else:
        user.email_otp_resend_count = 0

    cooldown_secs = _next_otp_cooldown_seconds(user.email_otp_resend_count)
    user.email_otp_code = otp
    user.email_otp_expires_at = now + timedelta(minutes=OTP_EXPIRY_MINUTES)
    user.email_otp_cooldown_until = now + timedelta(seconds=cooldown_secs)
    user.save(
        update_fields=[
            "email_otp_code",
            "email_otp_expires_at",
            "email_otp_resend_count",
            "email_otp_cooldown_until",
        ]
    )

    subject, plain_message, html_message = build_otp_email(
        user.full_name or user.username,
        otp,
        OTP_EXPIRY_MINUTES,
    )
    smtp_active = "smtp" in settings.EMAIL_BACKEND.lower()
    enqueue_email(user.email, subject, plain_message, html_message)

    return {
        "cooldown_seconds": cooldown_secs,
        "expires_in_seconds": OTP_EXPIRY_MINUTES * 60,
        "retry_count": user.email_otp_resend_count,
        "smtp_sent": smtp_active,
        "smtp_error": "",
    }


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user: User = serializer.save()
        otp_info = _generate_and_send_otp(user, is_resend=False)
        log_action(user, "REGISTRATION_SUBMITTED", user.username, user.department)
        msg = (
            f"Registration submitted! A 6-digit verification OTP has been sent to {user.email} (valid for {OTP_EXPIRY_MINUTES} minutes)."
            if not otp_info["smtp_error"]
            else f"Registration saved, but email delivery failed ({otp_info['smtp_error']}). Please use Resend OTP."
        )
        return Response(
            {
                "message": msg,
                "email": user.email,
                "otp_expires_in_seconds": otp_info["expires_in_seconds"],
                "resend_cooldown_seconds": otp_info["cooldown_seconds"],
                "smtp_sent": otp_info["smtp_sent"],
                "user": UserSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


def _notify_approvers_after_verification(user: User) -> int:
    """Notify Super Admin and the user's Department Chairman ONLY after email OTP verification succeeds."""
    if not user.email_verified or user.approval_status == User.ApprovalStatus.APPROVED:
        return 0
    approvers = User.objects.filter(
        Q(role=User.Role.SUPER_ADMIN) | Q(is_superuser=True)
        | (Q(role=User.Role.CHAIRMAN, department=user.department) if user.department_id else Q(pk__in=[]))
    ).distinct()
    dept_label = user.department.code if user.department else "CSE"
    created = 0
    for approver in approvers:
        Notification.objects.create(
            recipient=approver,
            title=f"Verified Registration Pending Approval ({user.username})",
            message=(
                f"{user.full_name} ({user.username}, {user.get_role_display()} — {dept_label}) "
                f"has verified their email ({user.email}) and is ready for approval."
            ),
            link="/approvals",
            category="APPROVAL",
        )
        created += 1
    return created


class VerifyOTPView(APIView):
    """POST /api/auth/verify-otp/ — Verify 6-digit OTP within 5-minute expiry, set is_verified=True, clear OTP."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        identifier = (request.data.get("email") or request.data.get("identifier") or "").strip()
        otp = (request.data.get("otp") or "").strip()
        if not identifier or not otp:
            return Response({"detail": "Email and 6-digit OTP code are required."}, status=400)
        if not otp.isdigit() or len(otp) != 6:
            return Response({"detail": "OTP must be a 6-digit numeric code."}, status=400)

        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found for this email or Student ID."}, status=404)
        if user.email_verified:
            return Response({"verified": True, "already_verified": True, "message": "Your email is already verified. You can sign in."})

        if not user.email_otp_code or not user.email_otp_expires_at:
            return Response({"detail": "No active OTP found. Please click Resend OTP to request a new code."}, status=400)
        if timezone.now() > user.email_otp_expires_at:
            return Response({"detail": "OTP has expired (5-minute limit). Please click Resend OTP to get a new code."}, status=400)
        if not hmac.compare_digest(user.email_otp_code, otp):
            return Response({"detail": "Invalid OTP code. Please check your email and try again."}, status=400)

        user.email_verified = True
        user.email_otp_code = ""
        user.email_otp_expires_at = None
        user.email_otp_resend_count = 0
        user.email_otp_cooldown_until = None
        user.email_verification_token = ""
        user.save(
            update_fields=[
                "email_verified",
                "email_otp_code",
                "email_otp_expires_at",
                "email_otp_resend_count",
                "email_otp_cooldown_until",
                "email_verification_token",
            ]
        )
        log_action(user, "EMAIL_OTP_VERIFIED", user.username, user.department)
        _notify_approvers_after_verification(user)
        return Response(
            {
                "verified": True,
                "message": "Email verified successfully! Your Department Chairman and Admin have been notified to approve your account.",
            }
        )


class ResendOTPView(APIView):
    """POST /api/auth/resend-otp/ — Resend 6-digit OTP with progressive cooldown (30s -> 45s -> 60s -> 120s -> 300s)."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        identifier = (request.data.get("email") or request.data.get("identifier") or "").strip()
        if not identifier:
            return Response({"detail": "Email or Student ID is required."}, status=400)
        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found for this email or Student ID."}, status=404)
        if user.email_verified:
            return Response({"verified": True, "already_verified": True, "message": "Email is already verified."})

        now = timezone.now()
        if user.email_otp_cooldown_until and now < user.email_otp_cooldown_until:
            remaining = max(1, int((user.email_otp_cooldown_until - now).total_seconds()))
            return Response(
                {
                    "detail": f"Please wait {remaining} seconds before requesting another OTP.",
                    "cooldown_seconds": remaining,
                    "retry_count": user.email_otp_resend_count,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        otp_info = _generate_and_send_otp(user, is_resend=True)
        if otp_info["smtp_error"]:
            return Response(
                {"detail": f"Could not send OTP via SMTP: {otp_info['smtp_error']}"},
                status=500,
            )
        log_action(user, "EMAIL_OTP_RESENT", user.username, user.department, {"retry_count": otp_info["retry_count"]})
        return Response(
            {
                "sent": True,
                "email": user.email,
                "otp_expires_in_seconds": otp_info["expires_in_seconds"],
                "cooldown_seconds": otp_info["cooldown_seconds"],
                "retry_count": otp_info["retry_count"],
                "smtp_sent": otp_info["smtp_sent"],
                "message": f"A new 6-digit OTP has been sent to {user.email} (valid for {OTP_EXPIRY_MINUTES} minutes).",
            }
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
        _notify_approvers_after_verification(user)
        return Response({"status": "ok", "message": "Email verified successfully! Redirecting to login..."})


def _generate_and_send_reset_otp(user: User, is_resend: bool = False) -> dict:
    """Generate a 6-digit password-reset OTP (5-min expiry), store with progressive cooldown, and email via pooled worker."""
    now = timezone.now()
    otp = f"{secrets.randbelow(900000) + 100000}"
    if is_resend:
        user.password_reset_otp_resend_count = (user.password_reset_otp_resend_count or 0) + 1
    else:
        user.password_reset_otp_resend_count = 0

    cooldown_secs = _next_otp_cooldown_seconds(user.password_reset_otp_resend_count)
    user.password_reset_otp_code = otp
    user.password_reset_otp_expires_at = now + timedelta(minutes=OTP_EXPIRY_MINUTES)
    user.password_reset_otp_cooldown_until = now + timedelta(seconds=cooldown_secs)
    user.save(
        update_fields=[
            "password_reset_otp_code",
            "password_reset_otp_expires_at",
            "password_reset_otp_resend_count",
            "password_reset_otp_cooldown_until",
        ]
    )

    subject, plain_text, html_body = build_password_reset_otp_email(
        user.full_name or user.username,
        otp,
        OTP_EXPIRY_MINUTES,
    )
    smtp_active = "smtp" in settings.EMAIL_BACKEND.lower()
    enqueue_email(user.email, subject, plain_text, html_body)

    return {
        "cooldown_seconds": cooldown_secs,
        "expires_in_seconds": OTP_EXPIRY_MINUTES * 60,
        "retry_count": user.password_reset_otp_resend_count,
        "smtp_sent": smtp_active,
    }


class ForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        identifier = (request.data.get("identifier") or "").strip()
        if not identifier:
            return Response({"detail": "Please enter your email or username."}, status=400)
        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found with that email or username."}, status=404)

        now = timezone.now()
        if user.password_reset_otp_cooldown_until and now < user.password_reset_otp_cooldown_until:
            remaining = max(1, int((user.password_reset_otp_cooldown_until - now).total_seconds()))
            return Response(
                {
                    "status": "ok",
                    "email": user.email,
                    "cooldown_seconds": remaining,
                    "otp_expires_in_seconds": OTP_EXPIRY_MINUTES * 60,
                    "message": f"An OTP was already sent to {user.email}. Please check your inbox or wait {remaining}s to resend.",
                }
            )

        otp_info = _generate_and_send_reset_otp(user, is_resend=False)
        log_action(user, "PASSWORD_RESET_OTP_REQUESTED", user.username, user.department)
        return Response(
            {
                "status": "ok",
                "email": user.email,
                "cooldown_seconds": otp_info["cooldown_seconds"],
                "otp_expires_in_seconds": otp_info["expires_in_seconds"],
                "smtp_sent": otp_info["smtp_sent"],
                "message": f"A 6-digit verification OTP has been sent to {user.email} (valid for {OTP_EXPIRY_MINUTES} minutes).",
            }
        )


class VerifyResetOTPView(APIView):
    """POST /api/auth/forgot-password/verify-otp/ — Verify 6-digit password reset OTP and return single-use reset_token."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        identifier = (request.data.get("email") or request.data.get("identifier") or "").strip()
        otp = (request.data.get("otp") or "").strip()
        if not identifier or not otp:
            return Response({"detail": "Email and 6-digit OTP code are required."}, status=400)
        if not otp.isdigit() or len(otp) != 6:
            return Response({"detail": "OTP must be a 6-digit numeric code."}, status=400)

        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found for this email or Student ID."}, status=404)
        if not user.password_reset_otp_code or not user.password_reset_otp_expires_at:
            return Response({"detail": "No active OTP found. Please click Resend code to request a new one."}, status=400)
        if timezone.now() > user.password_reset_otp_expires_at:
            return Response({"detail": "OTP has expired (5-minute limit). Please click Resend code."}, status=400)
        if not hmac.compare_digest(user.password_reset_otp_code, otp):
            return Response({"detail": "That code isn't right. Please try again."}, status=400)

        reset_token = uuid.uuid4().hex
        user.password_reset_token = reset_token
        user.password_reset_otp_code = ""
        user.password_reset_otp_expires_at = None
        user.password_reset_otp_resend_count = 0
        user.password_reset_otp_cooldown_until = None
        user.save(
            update_fields=[
                "password_reset_token",
                "password_reset_otp_code",
                "password_reset_otp_expires_at",
                "password_reset_otp_resend_count",
                "password_reset_otp_cooldown_until",
            ]
        )
        log_action(user, "PASSWORD_RESET_OTP_VERIFIED", user.username, user.department)
        return Response(
            {
                "verified": True,
                "reset_token": reset_token,
                "message": "OTP verified! You can now set your new password.",
            }
        )


class ResendResetOTPView(APIView):
    """POST /api/auth/forgot-password/resend-otp/ — Resend 6-digit password reset OTP with progressive cooldown."""
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        identifier = (request.data.get("email") or request.data.get("identifier") or "").strip()
        if not identifier:
            return Response({"detail": "Email or Student ID is required."}, status=400)
        user = User.objects.filter(Q(email__iexact=identifier) | Q(username__iexact=identifier)).first()
        if not user:
            return Response({"detail": "No account found for this email or Student ID."}, status=404)

        now = timezone.now()
        if user.password_reset_otp_cooldown_until and now < user.password_reset_otp_cooldown_until:
            remaining = max(1, int((user.password_reset_otp_cooldown_until - now).total_seconds()))
            return Response(
                {
                    "detail": f"Please wait {remaining} seconds before requesting another OTP.",
                    "cooldown_seconds": remaining,
                    "retry_count": user.password_reset_otp_resend_count,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        otp_info = _generate_and_send_reset_otp(user, is_resend=True)
        log_action(user, "PASSWORD_RESET_OTP_RESENT", user.username, user.department, {"retry_count": otp_info["retry_count"]})
        return Response(
            {
                "sent": True,
                "email": user.email,
                "otp_expires_in_seconds": otp_info["expires_in_seconds"],
                "cooldown_seconds": otp_info["cooldown_seconds"],
                "retry_count": otp_info["retry_count"],
                "smtp_sent": otp_info["smtp_sent"],
                "message": f"A new 6-digit OTP has been sent to {user.email} (valid for {OTP_EXPIRY_MINUTES} minutes).",
            }
        )


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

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
        return Response(UserSerializer(request.user, context={"request": request}).data)


class SetCurrentSemesterView(APIView):
    """POST /api/auth/set-current-semester/ — Student selects their current semester (1Y1S..4Y2S) upon login."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        u: User = request.user
        if u.role != User.Role.STUDENT or not hasattr(u, "student_profile"):
            return Response({"detail": "Current semester selection applies to Students only."}, status=403)
        sem = (request.data.get("current_semester") or "").strip().upper()
        valid_sems = ("1Y1S", "1Y2S", "2Y1S", "2Y2S", "3Y1S", "3Y2S", "4Y1S", "4Y2S")
        if sem not in valid_sems:
            return Response({"detail": f"Invalid semester. Choose one of: {', '.join(valid_sems)}"}, status=400)
        sp = u.student_profile
        sp.current_semester = sem
        dept = u.department or Department.objects.filter(code="CSE").first()
        auto_codes = list(
            Course.objects.filter(department=dept, semester_code=sem)
            .exclude(credit=0)
            .order_by("code")
            .values_list("code", flat=True)
        )
        if auto_codes:
            sp.regular_courses = ",".join(auto_codes)
        sp.save(update_fields=["current_semester", "regular_courses"])
        log_action(u, "CURRENT_SEMESTER_SELECTED", f"{sp.student_id} -> {sem}", u.department)
        return Response({
            "status": "ok",
            "current_semester": sp.current_semester,
            "user": UserSerializer(u, context={"request": request}).data,
        })


def _parse_exam_date(date_str: str):
    """Parse DD-MM-YYYY or YYYY-MM-DD exam date string into a date object, or None."""
    raw = (date_str or "").strip()
    for fmt in ("%d-%m-%Y", "%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def _admit_approval_window_status(date_str: str) -> tuple[bool, str]:
    """Return (is_open, opens_on_str). Admit Card approvals open 7 days before Starting Date of Examination."""
    exam_dt = _parse_exam_date(date_str)
    if not exam_dt:
        return False, "when Chairman/Exam Controller sets the exam date"
    opens_on = exam_dt - timedelta(days=7)
    today = timezone.localdate()
    return today >= opens_on, opens_on.strftime("%d-%m-%Y")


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

        # Only show email-verified accounts in Pending Approvals (unverified accounts never notify/appear for Admin/Chairman)
        qs = User.objects.select_related("department").prefetch_related("student_profile").filter(
            email_verified=True
        ).exclude(
            approval_status=User.ApprovalStatus.APPROVED
        )
        # Only include verified, approved students who have actually applied for Admit Card (within 7 days of exam) or Alumni
        raw_students = (
            StudentProfile.objects.select_related("user", "user__department", "session", "hall")
            .filter(
                user__email_verified=True,
                user__approval_status=User.ApprovalStatus.APPROVED,
            )
            .filter(
                Q(ucam_registered=True)
                | Q(admit_card_approved=True)
                | Q(alumni_requested=True)
                | Q(is_alumni=True)
            )
        )
        eligible_sp_ids = []
        for sp_row in raw_students:
            window_open, _ = _admit_approval_window_status(sp_row.current_exam_start_date)
            has_admit_ready = sp_row.admit_card_approved or (sp_row.ucam_registered and window_open)
            has_alumni_req = sp_row.alumni_requested or sp_row.is_alumni
            if has_admit_ready or has_alumni_req:
                eligible_sp_ids.append(sp_row.id)
        students = StudentProfile.objects.select_related("user", "user__department", "session", "hall").filter(
            id__in=eligible_sp_ids
        )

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
            "pending_registrations": UserSerializer(qs, many=True, context={"request": request}).data,
            "students_admin_list": UserSerializer([s.user for s in students], many=True, context={"request": request}).data,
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
        action = request.data.get("action")

        # Chairman / Batch Exam Controller / Admin / Register can set Starting Date of Examination for an entire Session
        if action == "set_session_exam_date" or student_id.lower() == "session-schedule":
            if actor.role not in (
                User.Role.SUPER_ADMIN,
                User.Role.CHAIRMAN,
                User.Role.EXAM_CONTROLLER,
                User.Role.DEPT_REGISTER,
            ) and not actor.is_superuser:
                return Response({"detail": "Only Chairman or Batch Exam Controller can set the Examination Starting Date."}, status=403)
            session_name = (request.data.get("session_name") or "").strip()
            current_semester_code = (request.data.get("current_semester_code") or "").strip().upper()
            exam_start_date = (request.data.get("exam_start_date") or "").strip()
            exam_held_in = (request.data.get("exam_held_in") or "").strip()
            exam_title = (request.data.get("exam_title") or "").strip()
            if not session_name or not exam_start_date:
                return Response({"detail": "Session and Starting Date of Examination are required."}, status=400)
            sess_obj = AcademicSession.objects.filter(name=session_name).first()
            if sess_obj:
                if current_semester_code:
                    sess_obj.current_semester_code = current_semester_code
                if exam_title:
                    sess_obj.exam_title = exam_title
                if exam_held_in:
                    sess_obj.exam_held_in = exam_held_in
                sess_obj.exam_start_date = exam_start_date
                sess_obj.save()
            qs = StudentProfile.objects.filter(session__name=session_name)
            if actor.department and actor.role != User.Role.SUPER_ADMIN and not actor.is_superuser:
                qs = qs.filter(user__department=actor.department)
            update_kwargs = {"current_exam_start_date": exam_start_date}
            if exam_title:
                update_kwargs["current_exam_title"] = exam_title
            if exam_held_in:
                update_kwargs["current_exam_held_in"] = exam_held_in
            updated = qs.update(**update_kwargs)
            window_open, opens_on = _admit_approval_window_status(exam_start_date)
            queued_notified = 0
            if window_open:
                pending_admits = qs.filter(ucam_registered=True, admit_card_approved=False).select_related("user", "user__department")
                if pending_admits.exists():
                    dept = actor.department or Department.objects.filter(code="CSE").first()
                    reviewers = User.objects.filter(
                        department=dept,
                        role__in=[User.Role.CHAIRMAN, User.Role.DEPT_REGISTER],
                        approval_status=User.ApprovalStatus.APPROVED,
                    )
                    cnt = pending_admits.count()
                    ntitle = f"Admit Card Window Open ({session_name})"
                    nmsg = f"Exam starts on {exam_start_date} (within 7 days). {cnt} student Admit Card request(s) for Session {session_name} are now ready for approval."
                    for rev in reviewers:
                        if not Notification.objects.filter(recipient=rev, title=ntitle, is_read=False).exists():
                            Notification.objects.create(
                                recipient=rev,
                                title=ntitle,
                                message=nmsg,
                                link="/approvals",
                                category="APPROVAL",
                            )
                    queued_notified = cnt
            log_action(
                actor,
                "ADMIT_EXAM_DATE_SET",
                session_name,
                actor.department,
                {"exam_start_date": exam_start_date, "exam_title": exam_title, "students_updated": updated},
            )
            return Response(
                {
                    "status": "ok",
                    "session_name": session_name,
                    "exam_start_date": exam_start_date,
                    "admit_window_open": window_open,
                    "admit_window_opens_on": opens_on,
                    "students_updated": updated,
                    "queued_notified": queued_notified,
                    "message": (
                        f"Starting Date of Examination set to {exam_start_date} for Session {session_name} ({updated} student(s) updated). "
                        f"Admit Card approval requests open 7 days prior (on {opens_on})."
                    ),
                }
            )

        sp = StudentProfile.objects.select_related("user", "user__department").filter(student_id__iexact=student_id).first()
        if not sp:
            return Response({"detail": "Student not found."}, status=404)
        if action == "dismiss_rejection" and actor.id == sp.user_id:
            sp.admit_card_rejected = False
            sp.admit_card_rejection_comment = ""
            sp.save()
            return Response({"status": "ok", "message": "Rejection notice dismissed.", "user": UserSerializer(sp.user, context={"request": request}).data})
        if action in ("mark_ucam_registered", "submit_admit_info") and actor.id == sp.user_id:
            sp.ucam_registered = True
            sp.admit_card_rejected = False
            sp.admit_card_rejection_comment = ""
            sem_code = (request.data.get("current_semester") or "").strip().upper()
            sess_name = (request.data.get("session_name") or "").strip()
            if sess_name:
                sess_obj = AcademicSession.objects.filter(name=sess_name).first()
                if sess_obj:
                    sp.session = sess_obj
                    if sess_obj.exam_held_in:
                        sp.current_exam_held_in = sess_obj.exam_held_in
                    if sess_obj.exam_start_date:
                        sp.current_exam_start_date = sess_obj.exam_start_date
                    if sess_obj.exam_title:
                        sp.current_exam_title = sess_obj.exam_title
            if sem_code:
                SEM_TITLES = {
                    "1Y1S": "1st Year 1st Semester B.Sc. (Engg.) Final Examination",
                    "1Y2S": "1st Year 2nd Semester B.Sc. (Engg.) Final Examination",
                    "2Y1S": "2nd Year 1st Semester B.Sc. (Engg.) Final Examination",
                    "2Y2S": "2nd Year 2nd Semester B.Sc. (Engg.) Final Examination",
                    "3Y1S": "3rd Year 1st Semester B.Sc. (Engg.) Final Examination",
                    "3Y2S": "3rd Year 2nd Semester B.Sc. (Engg.) Final Examination",
                    "4Y1S": "4th Year 1st Semester B.Sc. (Engg.) Final Examination",
                    "4Y2S": "4th Year 2nd Semester B.Sc. (Engg.) Final Examination",
                }
                if sem_code in SEM_TITLES:
                    sp.current_exam_title = f"{SEM_TITLES[sem_code]}, {timezone.now().year}"
            reg_courses = (request.data.get("regular_courses") or "").strip()
            if not reg_courses and sem_code:
                dept = sp.user.department or Department.objects.filter(code="CSE").first()
                auto_codes = list(
                    Course.objects.filter(department=dept, semester_code=sem_code)
                    .exclude(credit=0)
                    .order_by("code")
                    .values_list("code", flat=True)
                )
                reg_courses = ",".join(auto_codes)
            if "regular_courses" in request.data or reg_courses:
                sp.regular_courses = reg_courses
            if "backlog_courses" in request.data:
                sp.backlog_courses = (request.data.get("backlog_courses") or "").strip()
            if "special_courses" in request.data:
                sp.special_courses = (request.data.get("special_courses") or "").strip()
            if request.data.get("father_name"):
                sp.user.father_name = request.data.get("father_name").strip()
            if request.data.get("photo_data"):
                ok_img, img_err = validate_safe_data_uri(request.data.get("photo_data"), image_only=True)
                if not ok_img:
                    return Response({"detail": img_err}, status=400)
                sp.user.photo_data = request.data.get("photo_data")
            sp.user.save()
            sp.save()
            # Only notify Chairman / Register if within 7 days before Starting Date of Examination!
            window_open, opens_on = _admit_approval_window_status(sp.current_exam_start_date)
            if window_open:
                dept = sp.user.department or Department.objects.filter(code="CSE").first()
                reviewers = User.objects.filter(
                    department=dept,
                    role__in=[User.Role.CHAIRMAN, User.Role.DEPT_REGISTER],
                    approval_status=User.ApprovalStatus.APPROVED,
                )
                notif_title = f"Admit Card Approval Request: {sp.student_id}"
                notif_msg = f"{sp.user.full_name} ({sp.student_id}) submitted/updated Admit Card info for {sp.current_exam_title} (Exam starts {sp.current_exam_start_date})."
                for rev in reviewers:
                    existing_n = Notification.objects.filter(recipient=rev, title=notif_title, is_read=False).first()
                    if existing_n:
                        existing_n.message = notif_msg
                        existing_n.created_at = timezone.now()
                        existing_n.save(update_fields=["message", "created_at"])
                    else:
                        Notification.objects.create(
                            recipient=rev,
                            title=notif_title,
                            message=notif_msg,
                            link="/approvals",
                            category="APPROVAL",
                        )
            log_action(actor, "ADMIT_INFO_SUBMITTED", sp.student_id, sp.user.department)
            status_msg = (
                "Admit Card application submitted! Chairman / Register has been notified for approval."
                if window_open
                else f"Admit Card info saved! Chairman / Register will automatically receive your approval request 7 days before the exam starts (from {opens_on}, for exam on {sp.current_exam_start_date})."
            )
            return Response({
                "status": "ok",
                "admit_window_open": window_open,
                "admit_window_opens_on": opens_on,
                "message": status_msg,
                "user": UserSerializer(sp.user, context={"request": request}).data,
            })
        if actor.role not in (User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.EXAM_CONTROLLER, User.Role.DEPT_REGISTER) and not actor.is_superuser:
            return Response({"detail": "Only Chairman, Batch Exam Controller, Departmental Register, or Admin can manage Admit Cards."}, status=403)
        if action == "set_exam_date":
            exam_start_date = (request.data.get("exam_start_date") or "").strip()
            if not exam_start_date:
                return Response({"detail": "Starting Date of Examination is required."}, status=400)
            sp.current_exam_start_date = exam_start_date
            if request.data.get("exam_title"):
                sp.current_exam_title = request.data.get("exam_title").strip()
            sp.save(update_fields=["current_exam_start_date", "current_exam_title"])
            log_action(actor, "ADMIT_EXAM_DATE_SET", sp.student_id, sp.user.department, {"exam_start_date": exam_start_date})
            return Response({"status": "ok", "current_exam_start_date": sp.current_exam_start_date})
        if action == "approve":
            exam_start_date = (request.data.get("exam_start_date") or "").strip()
            if exam_start_date:
                sp.current_exam_start_date = exam_start_date
            sp.admit_card_approved = True
            sp.admit_card_rejected = False
            sp.admit_card_rejection_comment = ""
            sp.admit_card_approved_by = actor
            sp.save()
            log_action(actor, "ADMIT_CARD_APPROVED", sp.student_id, sp.user.department, {"exam_start_date": sp.current_exam_start_date})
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
        if action == "dismiss_rejection" and actor.id == sp.user_id:
            sp.alumni_rejected = False
            sp.alumni_rejection_comment = ""
            sp.save()
            return Response({"status": "ok", "message": "Alumni rejection notice dismissed.", "user": UserSerializer(sp.user, context={"request": request}).data})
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
            "students": UserSerializer([s.user for s in qs], many=True, context={"request": request}).data,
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
        if photo_data:
            ok_img, img_err = validate_safe_data_uri(photo_data, image_only=True)
            if not ok_img:
                return Response({"detail": img_err}, status=400)
        if mode == "photo_only":
            if photo_data:
                user.photo_data = photo_data
                user.save()
            return Response({"status": "ok", "message": "Photo updated on your ID Card & Admit Card!", "user": UserSerializer(user).data})
        # Strictly ONE pending request per student: if a pending request already exists, update it in place instead of creating duplicates!
        pending_qs = IDCardCorrectionRequest.objects.filter(
            student=sp, status=IDCardCorrectionRequest.Status.PENDING
        ).order_by("-created_at")
        existing_req = pending_qs.first()
        if existing_req:
            existing_req.proposed_full_name = (request.data.get("full_name") or "").strip()
            existing_req.proposed_father_name = (request.data.get("father_name") or "").strip()
            existing_req.proposed_nid_or_birth_id = (request.data.get("nid_or_birth_id") or "").strip()
            existing_req.proposed_blood_group = normalize_blood_group(request.data.get("blood_group") or "")
            if photo_data:
                existing_req.proposed_photo_data = photo_data
            existing_req.note = (request.data.get("note") or "").strip()
            existing_req.save()
            # Clean up any older duplicate pending rows if present
            pending_qs.exclude(id=existing_req.id).delete()
            req_obj = existing_req
            msg_text = "Your pending correction request was updated (Chairman / Register receives only ONE request)."
            resp_status = 200
        else:
            req_obj = IDCardCorrectionRequest.objects.create(
                student=sp,
                proposed_full_name=(request.data.get("full_name") or "").strip(),
                proposed_father_name=(request.data.get("father_name") or "").strip(),
                proposed_nid_or_birth_id=(request.data.get("nid_or_birth_id") or "").strip(),
                proposed_blood_group=normalize_blood_group(request.data.get("blood_group") or ""),
                proposed_photo_data=photo_data,
                note=(request.data.get("note") or "").strip(),
            )
            msg_text = "Correction request sent to Departmental Register & Chairman for approval!"
            resp_status = 201
        log_action(user, "ID_CARD_CORRECTION_SUBMITTED", sp.student_id, user.department)
        return Response({
            "status": "ok",
            "message": msg_text,
            "request": IDCardCorrectionRequestSerializer(req_obj).data,
        }, status=resp_status)


class AdmitCardSuggestionsView(APIView):
    """Auto-fills Regular Courses from Current Semester + Session, detects uncleared Backlog (F) courses
    from previous results, and applies the official MBSTU Running-Batch Rule:
    - If a running batch currently exists for the failed course's semester -> Suggest under BACKLOG Courses.
    - If NO running batch currently exists for that semester -> Suggest under SPECIAL Courses.
    """
    permission_classes = [permissions.IsAuthenticated]

    SEM_LABELS = {
        "1Y1S": "1st Year 1st Semester B.Sc. (Engg.) Final Examination",
        "1Y2S": "1st Year 2nd Semester B.Sc. (Engg.) Final Examination",
        "2Y1S": "2nd Year 1st Semester B.Sc. (Engg.) Final Examination",
        "2Y2S": "2nd Year 2nd Semester B.Sc. (Engg.) Final Examination",
        "3Y1S": "3rd Year 1st Semester B.Sc. (Engg.) Final Examination",
        "3Y2S": "3rd Year 2nd Semester B.Sc. (Engg.) Final Examination",
        "4Y1S": "4th Year 1st Semester B.Sc. (Engg.) Final Examination",
        "4Y2S": "4th Year 2nd Semester B.Sc. (Engg.) Final Examination",
    }

    @staticmethod
    def _batch_label(start_year: int) -> str:
        # 2023-24 -> 21st Batch (offset = 2002)
        num = start_year - 2002
        if num <= 0:
            return f"{start_year}-{str(start_year + 1)[-2:]}"
        if 10 <= num % 100 <= 20:
            suf = "th"
        else:
            suf = {1: "st", 2: "nd", 3: "rd"}.get(num % 10, "th")
        return f"{num}{suf} Batch"

    def get(self, request, student_id: str):
        sp = StudentProfile.objects.select_related("user", "user__department", "session").filter(
            student_id__iexact=student_id
        ).first()
        if not sp:
            return Response({"detail": "Student not found."}, status=404)
        if request.user.id != sp.user_id and request.user.role not in (
            User.Role.SUPER_ADMIN, User.Role.CHAIRMAN, User.Role.DEPT_REGISTER, User.Role.EXAM_CONTROLLER
        ):
            return Response({"detail": "Forbidden"}, status=403)

        dept = sp.user.department or Department.objects.filter(code="CSE").first()
        session_name = (request.query_params.get("session") or (sp.session.name if sp.session else "2023-24")).strip()

        # Infer default current semester if not explicitly provided
        sem_code = (request.query_params.get("semester") or "").strip().upper()
        if sem_code not in self.SEM_LABELS:
            sem_order = ["1Y1S", "1Y2S", "2Y1S", "2Y2S", "3Y1S", "3Y2S", "4Y1S", "4Y2S"]
            completed = [
                sr.semester_code[:4].upper()
                for sr in sp.semester_results.filter(is_backlog=False)
                if sr.semester_code[:4].upper() in sem_order
            ]
            if completed:
                max_idx = max(sem_order.index(s) for s in completed)
                sem_code = sem_order[min(max_idx + 1, len(sem_order) - 1)]
            else:
                sem_code = "3Y1S"

        # 1. Auto-fill Regular Courses for the selected Current Semester from official MBSTU CSE Syllabus
        reg_qs = Course.objects.filter(department=dept, semester_code=sem_code).exclude(credit=0).order_by("code")
        regular_courses = [
            {"code": c.code, "title": c.title, "credit": float(c.credit)}
            for c in reg_qs
        ]
        regular_csv = ",".join(c["code"] for c in regular_courses)

        # 2. Compute Active Running Batches across CSE based on Session start year & Current Semester parity
        try:
            student_start_year = int(session_name.split("-")[0])
        except (ValueError, IndexError):
            student_start_year = 2023
        student_year_num = int(sem_code[0])   # 1..4
        term_num = int(sem_code[2])           # 1 (Odd) or 2 (Even)

        # Reference academic year for 1st-year intake right now
        current_first_year_start = student_start_year + (student_year_num - 1)
        running_batches = []
        running_sem_map: dict[str, dict] = {}
        for y in (1, 2, 3, 4):
            batch_start = current_first_year_start - (y - 1)
            b_sess = f"{batch_start}-{str(batch_start + 1)[-2:]}"
            b_sem = f"{y}Y{term_num}S"
            info = {
                "semester_code": b_sem,
                "session": b_sess,
                "batch_label": self._batch_label(batch_start),
            }
            running_batches.append(info)
            running_sem_map[b_sem] = info

        # 3. Detect Uncleared Backlog (F) Courses from Student's Previous Exam Results
        failed_courses: dict[str, dict] = {}
        passed_codes: set[str] = set()
        cleared_backlog_sems: set[str] = set()

        for sr in sp.semester_results.prefetch_related("course_grades").all():
            base_sem = sr.semester_code[:4].upper()
            if sr.is_backlog and float(sr.credits_earned) >= float(sr.credits_taken) and float(sr.gpa) > 0:
                cleared_backlog_sems.add(base_sem)
            for cg in sr.course_grades.all():
                code = cg.course_code.strip().upper()
                if cg.letter_grade.strip().upper() == "F" or cg.status.lower() == "failed":
                    failed_courses[code] = {
                        "code": code,
                        "title": cg.course_title,
                        "semester_code": base_sem,
                        "credit": float(cg.credit),
                    }
                else:
                    passed_codes.add(code)

        suggested_backlog = []
        suggested_special = []
        cleared_backlogs = []

        for code, info in failed_courses.items():
            orig_sem = info["semester_code"]
            if code in passed_codes or orig_sem in cleared_backlog_sems:
                cleared_backlogs.append({**info, "status": "Already Cleared in Backlog Exam"})
                continue
            if orig_sem in running_sem_map:
                rb = running_sem_map[orig_sem]
                suggested_backlog.append({
                    **info,
                    "running_batch": f"{rb['batch_label']} ({rb['session']})",
                    "reason": f"Running batch in {orig_sem}: {rb['batch_label']} ({rb['session']})",
                })
            else:
                suggested_special.append({
                    **info,
                    "reason": f"No running batch in {orig_sem} this term — Register as Special Course",
                })

        return Response({
            "semester": sem_code,
            "session": session_name,
            "exam_title": f"{self.SEM_LABELS[sem_code]}, {timezone.now().year}",
            "term_type": "Odd Semester (1st Sem)" if term_num == 1 else "Even Semester (2nd Sem)",
            "regular_courses": regular_courses,
            "regular_courses_csv": regular_csv,
            "running_batches": running_batches,
            "suggested_backlog_courses": suggested_backlog,
            "suggested_special_courses": suggested_special,
            "cleared_backlog_courses": cleared_backlogs,
        })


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