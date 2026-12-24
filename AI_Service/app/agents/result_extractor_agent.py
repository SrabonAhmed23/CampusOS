import io
import re
from typing import Any
from pypdf import PdfReader

STUDENT_ID_RE = re.compile(r"\b(CE|IT|TE|ME)\d{5}\b", re.IGNORECASE)
COURSE_RE = re.compile(r"\b(CSE|ICT)\s*[-_]?\s*(\d{4})\b", re.IGNORECASE)
LOST_CREDIT_RE = re.compile(r"(\d+\.\d{2})\s*\(([^)]+)\)")
GPA_RE = re.compile(r"\b([0-3]\.\d{2}|4\.00)\b")
GRADE_RE = re.compile(r"\b(A\+|A-|A|B\+|B-|B|C\+|C|D|F)\b")


def extract_result_pdf(file_bytes: bytes, filename: str) -> dict[str, Any]:
    """Exam Controller AI Result Extraction Agent:
    Accurately parses official MBSTU Office of the Controller of Examinations Result PDFs
    (extracting Student IDs, Credit Earned, Lost Credit course codes like 2.00(CSE1109), GPA, and Result).
    """
    full_text = ""
    page_count = 1
    if filename.lower().endswith(".pdf"):
        reader = PdfReader(io.BytesIO(file_bytes))
        page_count = len(reader.pages)
        full_text = "\n".join((p.extract_text() or "") for p in reader.pages)
    else:
        full_text = file_bytes.decode("utf-8", errors="ignore")

    lines = [ln.strip() for ln in full_text.splitlines() if ln.strip()]
    courses_found = sorted({f"{m.group(1).upper()}{m.group(2)}" for m in COURSE_RE.finditer(full_text)})

    records: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    anomalies: list[str] = []

    for idx, ln in enumerate(lines):
        m_id = STUDENT_ID_RE.search(ln)
        if not m_id:
            continue
        sid = m_id.group(0).upper()
        if sid in seen_ids:
            continue
        seen_ids.add(sid)

        # Combine with next line if Lost Credit wrapped onto the following line
        combined = ln
        if idx + 1 < len(lines) and not STUDENT_ID_RE.search(lines[idx + 1]):
            next_ln = lines[idx + 1]
            if COURSE_RE.search(next_ln) or "(" in next_ln:
                combined = f"{ln} {next_ln}"

        lost_matches = LOST_CREDIT_RE.findall(combined)
        lost_courses: list[str] = []
        for _, inner in lost_matches:
            for cm in COURSE_RE.finditer(inner):
                lost_courses.append(f"{cm.group(1).upper()}{cm.group(2)}")

        # GPA is typically the last valid 0.00-4.00 float on the row (after Credit Earned)
        gpas = GPA_RE.findall(combined)
        gpa_val = float(gpas[-1]) if gpas else None

        # Letter grade (handle OCR artifact A / B cleanly)
        cleaned_for_grade = combined.replace("\ufffd", "-")
        grades = GRADE_RE.findall(cleaned_for_grade)
        has_fail = bool(lost_courses) or "F" in grades or "fail" in combined.lower() or "backlog" in combined.lower()

        if gpa_val is None and not grades:
            anomalies.append(f"{sid}: Could not detect GPA or letter grade on row (manual check advised).")
        elif gpa_val is not None and gpa_val < 2.25:
            anomalies.append(f"{sid}: Low GPA ({gpa_val:.2f}) — review academic standing.")

        status_label = f"Backlog ({', '.join(lost_courses)})" if lost_courses else ("Backlog / Fail Detected" if has_fail else "Passed")

        records.append({
            "student_id": sid,
            "detected_gpa": gpa_val,
            "detected_grades": grades[-3:],
            "lost_courses": lost_courses,
            "status": status_label,
            "raw_excerpt": combined[:140],
        })

    passed = sum(1 for r in records if r["status"] == "Passed")
    failed = len(records) - passed

    return {
        "filename": filename,
        "page_count": page_count,
        "detected_courses": courses_found,
        "total_students_extracted": len(records),
        "passed_count": passed,
        "backlog_or_fail_count": failed,
        "anomalies": anomalies[:15],
        "records": records[:100],
        "ready_for_exam_controller_approval": len(records) > 0,
    }
