"""Pure-Python Weekly Notice & Registrar Audit Log PDF generator + Chairman auto-notifier."""
from datetime import timedelta
from django.utils import timezone


def _pdf_escape(text: str) -> str:
    safe = (text or "").encode("latin-1", "replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_line(text: str, max_chars: int = 86) -> list[str]:
    words = (text or "").split()
    if not words:
        return [""]
    lines: list[str] = []
    cur = words[0]
    for w in words[1:]:
        if len(cur) + 1 + len(w) <= max_chars:
            cur += " " + w
        else:
            lines.append(cur)
            cur = w
    lines.append(cur)
    return lines


def build_weekly_notice_audit_pdf(dept_name: str, logs: list, week_start, week_end) -> bytes:
    """Generates a valid, crisp A4 PDF summarizing the week's Notice & Registrar Pin/Attachment Audit Log."""
    # Count actions
    counts = {
        "NOTICE_PUBLISHED": 0,
        "NOTICE_PINNED": 0,
        "NOTICE_UNPINNED": 0,
        "NOTICE_ATTACHMENT_ADDED": 0,
        "NOTICE_DELETED": 0,
    }
    for log in logs:
        if log.action in counts:
            counts[log.action] += 1

    # Build text lines per page (A4 = 595 x 842 pt)
    pages_ops: list[list[str]] = []
    current_ops: list[str] = []
    y = 795

    def start_page(page_num: int):
        nonlocal current_ops, y
        current_ops = []
        # Header banner
        current_ops.append("0.03 0.04 0.06 rg 36 760 523 56 re f")
        current_ops.append("1.00 0.79 0.00 rg 36 756 523 4 re f")
        current_ops.append("BT /F2 13 Tf 1 1 1 rg 48 795 Td (MAWLANA BHASHANI SCIENCE AND TECHNOLOGY UNIVERSITY) Tj ET")
        current_ops.append(
            f"BT /F1 9.5 Tf 0.95 0.85 0.35 rg 48 778 Td ({_pdf_escape(dept_name)} - Weekly Notice & Registrar Audit Log) Tj ET"
        )
        current_ops.append(
            f"BT /F1 8.5 Tf 0.85 0.87 0.92 rg 48 765 Td (Period: {week_start.strftime('%d %b %Y')} to {week_end.strftime('%d %b %Y')}  |  Page {page_num}) Tj ET"
        )
        y = 735

    page_num = 1
    start_page(page_num)

    # Summary Box on Page 1
    current_ops.append("0.96 0.95 0.93 rg 36 680 523 48 re f")
    current_ops.append("0.85 0.82 0.76 RG 0.6 w 36 680 523 48 re S")
    current_ops.append("BT /F2 10 Tf 0.03 0.04 0.06 rg 48 712 Td (WEEKLY GOVERNANCE SUMMARY) Tj ET")
    summary_line = (
        f"Total Events: {len(logs)}   |   Published: {counts['NOTICE_PUBLISHED']}   |   "
        f"Pinned: {counts['NOTICE_PINNED']}   |   Unpinned: {counts['NOTICE_UNPINNED']}   |   "
        f"Attachments: {counts['NOTICE_ATTACHMENT_ADDED']}   |   Deleted: {counts['NOTICE_DELETED']}"
    )
    current_ops.append(f"BT /F1 8.8 Tf 0.18 0.20 0.25 rg 48 693 Td ({_pdf_escape(summary_line)}) Tj ET")
    y = 660

    # Table Header
    current_ops.append("0.08 0.09 0.12 rg 36 644 523 20 re f")
    current_ops.append("BT /F2 8.5 Tf 1 1 1 rg 44 651 Td (DATE / TIME) Tj ET")
    current_ops.append("BT /F2 8.5 Tf 1 1 1 rg 142 651 Td (ACTION) Tj ET")
    current_ops.append("BT /F2 8.5 Tf 1 1 1 rg 255 651 Td (ACTOR & ROLE) Tj ET")
    current_ops.append("BT /F2 8.5 Tf 1 1 1 rg 382 651 Td (NOTICE / DETAILS) Tj ET")
    y = 628

    if not logs:
        current_ops.append(
            "BT /F1 10 Tf 0.35 0.38 0.44 rg 48 618 Td (No notice or pin/unpin activity recorded during this 7-day period.) Tj ET"
        )
    else:
        for idx, log in enumerate(logs):
            dt_str = timezone.localtime(log.created_at).strftime("%d %b %H:%M")
            action_label = log.action.replace("NOTICE_", "").replace("_", " ").title()
            actor_name = (log.actor.full_name if log.actor else "System")[:22]
            actor_str = f"{actor_name} ({log.actor_role or 'STAFF'})"
            det = log.details or {}
            extra = ""
            if det.get("attachment_name"):
                extra = f" [File: {det['attachment_name']}]"
            elif det.get("target_summary"):
                extra = f" [{det['target_summary']}]"
            desc_lines = _wrap_line(f"{log.target or ''}{extra}", max_chars=36)
            row_h = max(18, len(desc_lines) * 11 + 8)

            if y - row_h < 56:
                pages_ops.append(current_ops)
                page_num += 1
                start_page(page_num)

            if idx % 2 == 1:
                current_ops.append(f"0.97 0.97 0.98 rg 36 {y - row_h + 12} 523 {row_h} re f")
            current_ops.append(f"0.88 0.89 0.92 RG 0.4 w 36 {y - row_h + 12} m 559 {y - row_h + 12} l S")

            current_ops.append(f"BT /F1 8 Tf 0.2 0.22 0.28 rg 44 {y} Td ({_pdf_escape(dt_str)}) Tj ET")
            current_ops.append(f"BT /F2 8 Tf 0.05 0.07 0.12 rg 142 {y} Td ({_pdf_escape(action_label[:20])}) Tj ET")
            current_ops.append(f"BT /F1 8 Tf 0.2 0.22 0.28 rg 255 {y} Td ({_pdf_escape(actor_str[:26])}) Tj ET")
            for li, dline in enumerate(desc_lines[:3]):
                current_ops.append(f"BT /F1 8 Tf 0.12 0.14 0.18 rg 382 {y - li * 10.5} Td ({_pdf_escape(dline)}) Tj ET")
            y -= row_h

    # Footer on last page
    current_ops.append(
        f"BT /F1 8 Tf 0.45 0.48 0.54 rg 36 30 Td (Generated automatically by CampusOS MBSTU on {timezone.localtime().strftime('%d %b %Y, %I:%M %p')}) Tj ET"
    )
    pages_ops.append(current_ops)

    # Assemble PDF objects
    objects: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_regular_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    font_bold_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    page_ids: list[int] = []
    pages_placeholder_id = add_obj(b"")  # will fill after creating pages

    for ops in pages_ops:
        stream_bytes = "\n".join(ops).encode("latin-1", "replace")
        content_id = add_obj(
            f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii") + stream_bytes + b"\nendstream"
        )
        page_dict = (
            f"<< /Type /Page /Parent {pages_placeholder_id} 0 R "
            f"/MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 {font_regular_id} 0 R /F2 {font_bold_id} 0 R >> >> "
            f"/Contents {content_id} 0 R >>"
        ).encode("ascii")
        page_ids.append(add_obj(page_dict))

    kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_placeholder_id - 1] = (
        f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_ids)} >>".encode("ascii")
    )
    catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_placeholder_id} 0 R >>".encode("ascii"))

    # Write PDF with exact xref table
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out.extend(f"{i} 0 obj\n".encode("ascii"))
        out.extend(obj)
        out.extend(b"\nendobj\n")

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


def maybe_notify_chairman_weekly_report(dept, force: bool = False) -> int:
    """Notifies Department Chairman(s) at week-end (Thu/Fri/Sat) or when forced with a direct PDF download link."""
    from apps.accounts.models import AuditLog, User
    from apps.departments.models import Notification

    if not dept:
        return 0
    now = timezone.localtime()
    # MBSTU week ends Thursday–Saturday (weekday 3=Thu, 4=Fri, 5=Sat)
    is_week_end = now.weekday() in (3, 4, 5)
    if not force and not is_week_end:
        return 0

    week_start = now - timedelta(days=7)
    chairmen = list(User.objects.filter(department=dept, role=User.Role.CHAIRMAN, is_active=True))
    if not chairmen:
        return 0

    notice_actions = [
        "NOTICE_PUBLISHED",
        "NOTICE_PINNED",
        "NOTICE_UNPINNED",
        "NOTICE_ATTACHMENT_ADDED",
        "NOTICE_DELETED",
    ]
    logs_count = AuditLog.objects.filter(
        department=dept,
        action__in=notice_actions,
        created_at__gte=week_start,
    ).count()

    notified = 0
    for ch in chairmen:
        if not force:
            already = Notification.objects.filter(
                recipient=ch,
                category="WEEKLY_REPORT",
                created_at__gte=now - timedelta(days=5),
            ).exists()
            if already:
                continue
        Notification.objects.create(
            recipient=ch,
            title=f"Weekly Notice & Registrar Audit PDF ({week_start.strftime('%d %b')} - {now.strftime('%d %b')})",
            message=(
                f"{logs_count} notice governance action(s) logged this week (pins, unpins, attachments & publications). "
                f"Click to download the official PDF report."
            ),
            link="/notices?downloadWeeklyPdf=1",
            category="WEEKLY_REPORT",
        )
        notified += 1
    return notified
