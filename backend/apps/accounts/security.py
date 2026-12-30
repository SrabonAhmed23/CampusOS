"""Centralized CampusOS Security Utilities:
- File upload & magic-byte validation (PDF, ZIP, safe images)
- Data-URI XSS blocking (rejects HTML/SVG/JS data URIs)
- Safe path containment (prevents Path Traversal / Zip-Slip)
- HMAC-SHA256 Webhook signature verification (constant-time)
"""
import hashlib
import hmac
import os
import re
import zipfile

SAFE_DATA_URI_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
    "data:application/pdf;base64,",
    "data:application/msword;base64,",
    "data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,",
)

SAFE_IMAGE_DATA_URI_PREFIXES = (
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/webp;base64,",
)


def validate_safe_data_uri(value: str, image_only: bool = False, max_bytes: int = 12 * 1024 * 1024) -> tuple[bool, str]:
    """Blocks XSS via SVG/HTML/JS data URIs and enforces payload size cap."""
    if not value:
        return True, ""
    v = value.strip()
    if len(v) > max_bytes:
        return False, "Uploaded attachment exceeds maximum allowed size."
    # Allow https:// image URLs (e.g. faculty photos from cse.mbstu.ac.bd)
    if v.startswith("https://") or v.startswith("http://"):
        return True, ""
    lower = v.lower()
    allowed = SAFE_IMAGE_DATA_URI_PREFIXES if image_only else SAFE_DATA_URI_PREFIXES
    if not any(lower.startswith(p) for p in allowed):
        return False, "Unsupported or unsafe file type. Only PNG, JPG, WEBP" + ("" if image_only else ", PDF, DOC, DOCX") + " are allowed."
    return True, ""


def validate_pdf_upload(uploaded_file, max_bytes: int = 25 * 1024 * 1024) -> tuple[bool, str]:
    """Validates PDF extension, size limit, and %PDF magic header."""
    if not uploaded_file:
        return False, "No PDF file provided."
    name = (getattr(uploaded_file, "name", "") or "").lower()
    if not name.endswith(".pdf"):
        return False, "Only .pdf files are allowed."
    size = getattr(uploaded_file, "size", 0) or 0
    if size > max_bytes:
        return False, f"PDF exceeds maximum allowed size ({max_bytes // (1024 * 1024)}MB)."
    pos = uploaded_file.tell() if hasattr(uploaded_file, "tell") else None
    header = uploaded_file.read(5)
    if pos is not None and hasattr(uploaded_file, "seek"):
        uploaded_file.seek(pos)
    if not header.startswith(b"%PDF-"):
        return False, "Invalid PDF file signature."
    return True, ""


def sanitize_upload_id(raw_id: str) -> str:
    """Strictly allows hex/alphanumeric upload IDs to prevent path traversal."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]", "", (raw_id or "").strip())
    return cleaned[:64]


def is_safe_subpath(base_dir: str, target_path: str) -> bool:
    """Prevents path traversal (including sibling prefix bypasses like D:\\Base_evil)."""
    base_real = os.path.realpath(base_dir)
    target_real = os.path.realpath(target_path)
    try:
        return os.path.commonpath([base_real, target_real]) == base_real
    except ValueError:
        return False


def validate_zip_archive_safe(zip_path: str) -> tuple[bool, str]:
    """Checks ZIP magic bytes and blocks Zip-Slip (../) or excessive entry count."""
    if not os.path.isfile(zip_path):
        return False, "Archive file missing."
    with open(zip_path, "rb") as f:
        sig = f.read(4)
    if sig not in (b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"):
        return False, "Uploaded file is not a valid ZIP archive."
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            infos = zf.infolist()
            if len(infos) > 10000:
                return False, "ZIP archive contains too many entries."
            for info in infos:
                norm = info.filename.replace("\\", "/")
                if norm.startswith("/") or ".." in norm.split("/"):
                    return False, "ZIP archive rejected: unsafe path traversal entry detected."
    except zipfile.BadZipFile:
        return False, "Corrupted or invalid ZIP archive."
    return True, ""


def verify_webhook_signature(payload_bytes: bytes, signature_header: str, secret: str) -> bool:
    """Constant-time HMAC-SHA256 webhook signature verification."""
    if not secret or not signature_header:
        return False
    expected = hmac.new(secret.encode("utf-8"), payload_bytes, hashlib.sha256).hexdigest()
    provided = signature_header.replace("sha256=", "").strip()
    return hmac.compare_digest(expected, provided)
