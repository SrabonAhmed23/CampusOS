"""High-speed, non-blocking email delivery service for CampusOS MBSTU.

Supports:
1. Brevo HTTP API (FREE: 300/day = 9,000/month, ~200ms, works with Gmail sender) — set BREVO_API_KEY in .env
2. Resend HTTP API (FREE: 3,000/month, ~150ms) — set RESEND_API_KEY in .env
3. Persistent Pooled SMTP Worker (FREE Gmail: 500/day = 15,000/month; Google Workspace: 2,000/day)
   Reuses a warm TLS SMTP connection across queued emails to eliminate per-email handshake latency.
"""
import html as html_lib
import json
import logging
import os
import queue
import threading
import time
import urllib.request
from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection

logger = logging.getLogger(__name__)

_email_queue: "queue.Queue[dict]" = queue.Queue(maxsize=5000)
_worker_started = False
_worker_lock = threading.Lock()


def build_otp_email(full_name: str, otp: str, expiry_minutes: int = 5) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for the CampusOS 6-digit OTP email."""
    display_name = (full_name or "Student").strip()
    safe_name = html_lib.escape(display_name)
    subject = "CampusOS MBSTU — Verify Your Email Address"

    plain_text = (
        f"Hello {display_name},\n\n"
        f"Your CampusOS email verification code is:\n\n"
        f"    {otp}\n\n"
        f"This 6-digit OTP is valid for {expiry_minutes} minutes.\n"
        f"Enter it on the CampusOS verification page to verify your account.\n\n"
        f"If you did not create a CampusOS account, please ignore this email.\n"
        f"— CampusOS, Mawlana Bhashani Science and Technology University (MBSTU)"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 28px rgba(11,22,80,0.08);">
          <tr>
            <td style="background:#0b1854;background-image:linear-gradient(135deg,#07113b 0%,#0b1854 60%,#1d4ed8 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:21px;font-weight:800;color:#ffffff;letter-spacing:0.3px;">
                CampusOS
                <span style="font-size:11px;font-weight:700;color:#93c5fd;background:rgba(255,255,255,0.14);padding:3px 8px;border-radius:6px;margin-left:6px;vertical-align:middle;">MBSTU</span>
              </div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">Email Address Verification</div>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:600;color:#0f172a;">Hello {safe_name},</p>
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#334155;">
                Your CampusOS email verification code is:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center">
                    <div style="display:inline-block;padding:16px 36px;border-radius:12px;background-color:#f8fafc;border:2px solid #4f46e5;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#0b1854;">
                      {otp}
                    </div>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 10px 0;font-size:13.5px;line-height:1.6;color:#334155;">
                This 6-digit OTP is valid for <strong>{expiry_minutes} minutes</strong>.<br/>
                Enter it on the CampusOS verification page to verify your account.
              </p>
              <p style="margin:20px 0 0 0;font-size:12.5px;line-height:1.5;color:#64748b;">
                If you did not create a CampusOS account, please ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
              &mdash; <strong>CampusOS</strong>, Mawlana Bhashani Science and Technology University (MBSTU)
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, plain_text, html_body


def build_password_reset_otp_email(full_name: str, otp: str, expiry_minutes: int = 5) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for Password Reset 6-digit OTP email (same branded boxed-OTP card)."""
    display_name = (full_name or "User").strip()
    safe_name = html_lib.escape(display_name)
    subject = "CampusOS MBSTU — Password Reset Verification Code"

    plain_text = (
        f"Hello {display_name},\n\n"
        f"Your CampusOS password reset verification code is:\n\n"
        f"    {otp}\n\n"
        f"This 6-digit OTP is valid for {expiry_minutes} minutes.\n"
        f"Enter it on the CampusOS verification page to reset your password.\n\n"
        f"If you did not request a password reset, please ignore this email.\n"
        f"— CampusOS, Mawlana Bhashani Science and Technology University (MBSTU)"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 28px rgba(11,22,80,0.08);">
          <tr>
            <td style="background:#0b1854;background-image:linear-gradient(135deg,#07113b 0%,#0b1854 60%,#1d4ed8 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:21px;font-weight:800;color:#ffffff;letter-spacing:0.3px;">
                CampusOS
                <span style="font-size:11px;font-weight:700;color:#93c5fd;background:rgba(255,255,255,0.14);padding:3px 8px;border-radius:6px;margin-left:6px;vertical-align:middle;">MBSTU</span>
              </div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">Password Reset Verification</div>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:600;color:#0f172a;">Hello {safe_name},</p>
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#334155;">
                Your CampusOS password reset verification code is:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center">
                    <div style="display:inline-block;padding:16px 36px;border-radius:12px;background-color:#f8fafc;border:2px solid #4f46e5;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#0b1854;">
                      {otp}
                    </div>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 10px 0;font-size:13.5px;line-height:1.6;color:#334155;">
                This 6-digit OTP is valid for <strong>{expiry_minutes} minutes</strong>.<br/>
                Enter it on the CampusOS verification page to reset your password.
              </p>
              <p style="margin:20px 0 0 0;font-size:12.5px;line-height:1.5;color:#64748b;">
                If you did not request a password reset, please ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
              &mdash; <strong>CampusOS</strong>, Mawlana Bhashani Science and Technology University (MBSTU)
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, plain_text, html_body


def build_password_reset_email(full_name: str, reset_url: str) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for the CampusOS Password Reset email using the same branded card."""
    display_name = (full_name or "User").strip()
    safe_name = html_lib.escape(display_name)
    safe_url = html_lib.escape(reset_url, quote=True)
    subject = "CampusOS MBSTU — Reset Your Password"

    plain_text = (
        f"Hello {display_name},\n\n"
        f"We received a request to reset your CampusOS password.\n"
        f"Click the link below to set a new password:\n\n"
        f"    {reset_url}\n\n"
        f"If you did not request a password reset, please ignore this email.\n"
        f"— CampusOS, Mawlana Bhashani Science and Technology University (MBSTU)"
    )

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 10px 28px rgba(11,22,80,0.08);">
          <tr>
            <td style="background:#0b1854;background-image:linear-gradient(135deg,#07113b 0%,#0b1854 60%,#1d4ed8 100%);padding:24px 28px;text-align:center;">
              <div style="font-size:21px;font-weight:800;color:#ffffff;letter-spacing:0.3px;">
                CampusOS
                <span style="font-size:11px;font-weight:700;color:#93c5fd;background:rgba(255,255,255,0.14);padding:3px 8px;border-radius:6px;margin-left:6px;vertical-align:middle;">MBSTU</span>
              </div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:6px;">Password Reset Request</div>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:600;color:#0f172a;">Hello {safe_name},</p>
              <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#334155;">
                We received a request to reset your <strong>CampusOS</strong> account password. Click the button below to choose a new password:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 22px 0;">
                <tr>
                  <td align="center">
                    <a href="{safe_url}" style="display:inline-block;padding:14px 32px;border-radius:12px;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;letter-spacing:0.2px;">
                      Reset My Password
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 8px 0;font-size:12.5px;line-height:1.5;color:#64748b;">
                Or copy and paste this link into your browser:
              </p>
              <div style="padding:10px 14px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px;color:#334155;word-break:break-all;">
                {safe_url}
              </div>
              <p style="margin:20px 0 0 0;font-size:12.5px;line-height:1.5;color:#64748b;">
                If you did not request a password reset, you can safely ignore this email.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
              &mdash; <strong>CampusOS</strong>, Mawlana Bhashani Science and Technology University (MBSTU)
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, plain_text, html_body


def _send_via_brevo(recipient: str, subject: str, plain_text: str, html_body: str, api_key: str) -> None:
    sender_email = (
        os.getenv("BREVO_SENDER_EMAIL", "").strip()
        or settings.EMAIL_HOST_USER
        or "noreply@campusos.mbstu.ac.bd"
    )
    payload = json.dumps({
        "sender": {"name": "CampusOS MBSTU", "email": sender_email},
        "to": [{"email": recipient}],
        "subject": subject,
        "textContent": plain_text,
        "htmlContent": html_body,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=payload,
        headers={"accept": "application/json", "api-key": api_key, "content-type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        if resp.status >= 300:
            raise RuntimeError(f"Brevo API HTTP {resp.status}")


def _send_via_resend(recipient: str, subject: str, plain_text: str, html_body: str, api_key: str) -> None:
    payload = json.dumps({
        "from": settings.DEFAULT_FROM_EMAIL,
        "to": [recipient],
        "subject": subject,
        "text": plain_text,
        "html": html_body,
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=payload,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        if resp.status >= 300:
            raise RuntimeError(f"Resend API HTTP {resp.status}")


def _email_worker_loop():
    """Persistent worker thread that reuses a single warm SMTP connection for rapid burst delivery."""
    conn = None
    last_used = 0.0

    while True:
        try:
            job = _email_queue.get(timeout=45)
        except queue.Empty:
            # Close idle SMTP connection after 45s of inactivity
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
                conn = None
            continue

        recipient = job["recipient"]
        subject = job["subject"]
        plain_text = job["plain_text"]
        html_body = job["html_body"]
        brevo_key = os.getenv("BREVO_API_KEY", "").strip()
        resend_key = os.getenv("RESEND_API_KEY", "").strip()

        for attempt in range(2):
            try:
                if brevo_key:
                    _send_via_brevo(recipient, subject, plain_text, html_body, brevo_key)
                    print(f"[CampusOS Email] Delivered to {recipient} via Brevo API", flush=True)
                    break
                if resend_key:
                    _send_via_resend(recipient, subject, plain_text, html_body, resend_key)
                    print(f"[CampusOS Email] Delivered to {recipient} via Resend API", flush=True)
                    break

                # Warm persistent SMTP connection (avoids TCP/TLS/AUTH overhead on subsequent emails)
                if conn is None or (time.monotonic() - last_used) > 40:
                    if conn is not None:
                        try:
                            conn.close()
                        except Exception:
                            pass
                    conn = get_connection(fail_silently=False)
                    conn.open()

                msg = EmailMultiAlternatives(
                    subject=subject,
                    body=plain_text,
                    from_email=settings.DEFAULT_FROM_EMAIL,
                    to=[recipient],
                    connection=conn,
                )
                if html_body:
                    msg.attach_alternative(html_body, "text/html")
                msg.send(fail_silently=False)
                last_used = time.monotonic()
                print(f"[CampusOS Email] Delivered to {recipient} via pooled SMTP ({settings.EMAIL_HOST_USER})", flush=True)
                break
            except Exception as exc:
                # Reset stale SMTP connection and retry once
                if conn is not None:
                    try:
                        conn.close()
                    except Exception:
                        pass
                    conn = None
                if attempt == 1:
                    logger.error("Failed to send email to %s: %s", recipient, exc)
                    print(f"[CampusOS Email ERROR] Failed sending to {recipient}: {exc}", flush=True)
        _email_queue.task_done()


def _ensure_worker_started():
    global _worker_started
    if not _worker_started:
        with _worker_lock:
            if not _worker_started:
                t = threading.Thread(target=_email_worker_loop, name="campusos-email-worker", daemon=True)
                t.start()
                _worker_started = True


def enqueue_email(recipient: str, subject: str, plain_text: str, html_body: str = "") -> bool:
    """Queue an email for non-blocking background delivery (<1ms caller latency)."""
    _ensure_worker_started()
    try:
        _email_queue.put_nowait({
            "recipient": recipient,
            "subject": subject,
            "plain_text": plain_text,
            "html_body": html_body,
        })
        return True
    except queue.Full:
        logger.error("Email queue full; dropping email to %s", recipient)
        return False


def send_otp_email_sync(recipient: str, full_name: str, otp: str, expiry_minutes: int = 5) -> None:
    """Send the formatted HTML OTP email immediately (used for CLI verification/testing)."""
    subject, plain_text, html_body = build_otp_email(full_name, otp, expiry_minutes)
    msg = EmailMultiAlternatives(
        subject=subject,
        body=plain_text,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[recipient],
    )
    msg.attach_alternative(html_body, "text/html")
    msg.send(fail_silently=False)
