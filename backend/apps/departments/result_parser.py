import re
from decimal import Decimal
from pypdf import PdfReader

STUDENT_ROW_RE = re.compile(r"^(?:\d+\s+)?((?:CE|IT|TE|ME)\d{5})\s+(.*)$", re.IGNORECASE)
COURSE_CODE_RE = re.compile(r"\b(CSE|ICT)\s*[-_]?\s*(\d{4})\b", re.IGNORECASE)
OUT_OF_RE = re.compile(r"(\d+\.\d{2})\s*\(\s*Out\s+of\s+(\d+\.\d{2})\s*\)", re.IGNORECASE)
LOST_CREDIT_RE = re.compile(r"(\d+\.\d{2})\s*\(([^)]+)\)")
GPA_GRADE_RE = re.compile(r"([0-3]\.\d{2}|4\.00)\s+(A\+|A-|A|B\+|B-|B|C\+|C|D|F)\b")


def parse_mbstu_result_pdf_bytes(
    pdf_bytes: bytes,
    semester_code: str,
    exam_title: str = "",
    held_in: str = "",
    publication_date: str = "",
    default_total_credits: float = 19.75,
    primary_id_prefix: str = "CE24",
) -> list[dict]:
    """Parse an official MBSTU Controller of Examinations Result PDF into structured per-student records,
    automatically identifying Regular vs cross-session Backlog candidates.
    """
    import io

    reader = PdfReader(io.BytesIO(pdf_bytes))
    full_text = "\n".join((p.extract_text() or "") for p in reader.pages)
    lines = [ln.strip() for ln in full_text.splitlines() if ln.strip()]

    # Auto-detect metadata from header if not supplied
    if not publication_date:
        m_dt = re.search(r"Date:\s*(\d{2}[-./]\d{2}[-./]\d{4})", full_text)
        if m_dt:
            publication_date = m_dt.group(1).replace("-", ".")
    if not held_in:
        m_held = re.search(r"Held\s+in\s*:?\s*([A-Za-z]+\s*-\s*[A-Za-z]+\s*\d{4})", full_text)
        if m_held:
            held_in = m_held.group(1)
    if not exam_title:
        m_ex = re.search(r"(\d(?:st|nd|rd|th)\s+Year\s+\d(?:st|nd)\s+Semester\s+B\.Sc\.\s*\(Engg\.\)\s+Final\s+Examination,?\s*\d{4})", full_text)
        if m_ex:
            exam_title = m_ex.group(1)

    m_out = re.search(r"Out\s+of\s+(\d+\.\d{2})", full_text, re.IGNORECASE)
    if m_out:
        default_total_credits = float(m_out.group(1))

    # Merge multi-line student entries cleanly
    merged_rows: list[tuple[str, str]] = []
    for ln in lines:
        if ln.startswith("Page ") or ln.startswith("SL#") or ln.startswith("sd/-") or ln.startswith("Copy Forwarded"):
            continue
        m = STUDENT_ROW_RE.match(ln)
        if m:
            merged_rows.append((m.group(1).upper(), m.group(2).strip()))
        elif merged_rows:
            # Append continuation lines (wrapped Re-Add or Lost Credit course codes)
            if any(k in ln for k in ("(", ")", "CSE", "202", "Out of")) or GPA_GRADE_RE.search(ln):
                prev_id, prev_txt = merged_rows[-1]
                merged_rows[-1] = (prev_id, f"{prev_txt} {ln}")

    results: list[dict] = []
    seen: set[str] = set()
    for sid, raw in merged_rows:
        if sid in seen:
            continue
        cleaned = raw.replace("\ufffd", "-")
        m_gg = GPA_GRADE_RE.search(cleaned)
        if not m_gg:
            continue
        seen.add(sid)
        gpa_val = float(m_gg.group(1))
        letter_grade = m_gg.group(2)

        # Extract candidate name (text before first number or "(Re-Add")
        before_gpa = cleaned[: m_gg.start()].strip()
        name_part = re.split(r"\b\d+\.\d{2}\b", before_gpa)[0].strip()
        name_part = re.sub(r"\(Re-Add[^)]*\)?", "", name_part, flags=re.IGNORECASE).strip()
        candidate_name = name_part or sid

        # Extract credits earned & credits taken
        m_oo = OUT_OF_RE.search(before_gpa)
        if m_oo:
            credits_earned = float(m_oo.group(1))
            credits_taken = float(m_oo.group(2))
        else:
            floats = re.findall(r"\b(\d+\.\d{2})\b", before_gpa)
            credits_earned = float(floats[0]) if floats else default_total_credits
            credits_taken = default_total_credits

        # Extract Lost Credit course codes
        lost_courses: list[str] = []
        for _, inner in LOST_CREDIT_RE.findall(before_gpa):
            if "out of" in inner.lower():
                continue
            for cm in COURSE_CODE_RE.finditer(inner):
                lost_courses.append(f"{cm.group(1).upper()}{cm.group(2)}")

        # Identify Regular vs Backlog:
        # Cross-session student taking partial credits (Out of < full semester) or non-Re-Add earlier batch
        is_read_this_session = "2023-24" in raw or "2024-25" in raw
        is_primary_batch = sid.startswith(primary_id_prefix.upper()) or is_read_this_session
        is_backlog = (not is_primary_batch) or (credits_taken < default_total_credits - 0.5)

        results.append({
            "student_id": sid,
            "candidate_name": candidate_name,
            "semester_code": f"{semester_code} BL" if is_backlog else semester_code,
            "base_semester_code": semester_code,
            "exam_title": exam_title or f"{semester_code} B.Sc. (Engg.) Final Examination",
            "held_in": held_in or "2025",
            "publication_date": publication_date or "26.08.2025",
            "is_backlog": is_backlog,
            "credits_taken": round(credits_taken, 2),
            "credits_earned": round(credits_earned, 2),
            "lost_courses": ", ".join(dict.fromkeys(lost_courses)),
            "gpa": round(gpa_val, 2),
            "letter_grade": letter_grade,
        })

    return results
