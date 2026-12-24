import io
import re
from collections import Counter
from pypdf import PdfReader

COURSE_CODE_RE = re.compile(r"\b(CSE|ICT|MATH|PHY|CHEM|ENG|STAT)\s*[-_]?\s*(\d{4})\b", re.IGNORECASE)
SEMESTER_RE = re.compile(r"\b([1-4]Y[1-2]S|[1-4](?:st|nd|rd|th)\s+Year\s+[1-2](?:st|nd)\s+Semester)\b", re.IGNORECASE)
STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "have",
    "has", "had", "not", "but", "can", "will", "shall", "into", "about", "using", "used",
    "course", "department", "university", "mbstu", "page", "date", "student", "students",
    "section", "chapter", "lecture", "slide", "total", "marks", "exam", "semester",
}


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 120) -> list[str]:
    """Split extracted document text into overlapping semantic chunks for vector indexing (pgvector/RAG)."""
    clean = re.sub(r"\s+", " ", text).strip()
    if not clean:
        return []
    chunks: list[str] = []
    start = 0
    step = max(1, chunk_size - overlap)
    while start < len(clean):
        piece = clean[start : start + chunk_size].strip()
        if piece:
            chunks.append(piece)
        start += step
    return chunks


def extract_keywords(text: str, top_k: int = 8) -> list[str]:
    tokens = re.findall(r"[A-Za-z][A-Za-z0-9\-]{3,}", text.lower())
    filtered = [t for t in tokens if t not in STOPWORDS and not t.isdigit()]
    return [word for word, _ in Counter(filtered).most_common(top_k)]


def ingest_pdf_bytes(file_bytes: bytes, filename: str) -> dict:
    """Extract text page-by-page from a PDF, detect MBSTU course/semester, chunk for RAG, and summarize."""
    reader = PdfReader(io.BytesIO(file_bytes))
    pages_text: list[str] = []
    for page in reader.pages:
        try:
            pages_text.append((page.extract_text() or "").strip())
        except Exception:
            pages_text.append("")

    full_text = "\n\n".join(p for p in pages_text if p)
    chunks = chunk_text(full_text)
    keywords = extract_keywords(full_text)

    # Detect course code from filename or content
    m_code = COURSE_CODE_RE.search(filename) or COURSE_CODE_RE.search(full_text[:4000])
    detected_course = f"{m_code.group(1).upper()}{m_code.group(2)}" if m_code else "CSE"

    m_sem = SEMESTER_RE.search(filename) or SEMESTER_RE.search(full_text[:4000])
    detected_semester = m_sem.group(1) if m_sem else "General"

    preview = full_text[:360].replace("\n", " ").strip()
    if len(full_text) > 360:
        preview += "..."

    return {
        "filename": filename,
        "page_count": len(reader.pages),
        "character_count": len(full_text),
        "chunk_count": len(chunks),
        "detected_course": detected_course,
        "detected_semester": detected_semester,
        "keywords": keywords,
        "summary": preview or "No selectable text found (scanned PDF — ready for OCR stage).",
        "sample_chunks": chunks[:3],
    }
