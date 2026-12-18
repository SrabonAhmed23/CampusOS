import hashlib
import re
from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.schemas import SimilarityCheckRequest, SimilarityCheckResponse, SimilarityMatch
from app.tools.django_client import DjangoAPIClient

TOKEN_RE = re.compile(r"[a-z0-9]+")


def _normalize(text: str) -> str:
    return " ".join(TOKEN_RE.findall(text.lower()))


def _shingles(tokens: list[str], k: int = 3) -> set[tuple[str, ...]]:
    if len(tokens) < k:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i : i + k]) for i in range(len(tokens) - k + 1)}


def analyze_submissions(req: SimilarityCheckRequest) -> SimilarityCheckResponse:
    """Deterministic exact-copy (SHA-256) + near-duplicate (3-gram Jaccard) detector."""
    normalized = []
    for sub in req.submissions:
        norm = _normalize(sub.content)
        digest = hashlib.sha256(norm.encode("utf-8")).hexdigest()
        tokens = norm.split()
        normalized.append((sub.student_id, digest, _shingles(tokens)))

    flagged: list[SimilarityMatch] = []
    for i in range(len(normalized)):
        id_a, hash_a, sh_a = normalized[i]
        for j in range(i + 1, len(normalized)):
            id_b, hash_b, sh_b = normalized[j]
            if hash_a == hash_b and sh_a:
                flagged.append(SimilarityMatch(student_a=id_a, student_b=id_b, similarity=1.0, match_type="EXACT_COPY"))
                continue
            union = sh_a | sh_b
            if not union:
                continue
            jaccard = len(sh_a & sh_b) / len(union)
            if jaccard >= req.threshold:
                flagged.append(
                    SimilarityMatch(
                        student_a=id_a,
                        student_b=id_b,
                        similarity=round(jaccard, 3),
                        match_type="HIGH_SIMILARITY",
                    )
                )

    summary = (
        f"Checked {len(req.submissions)} submissions for {req.course_code} ({req.assignment_title}). "
        + (f"Flagged {len(flagged)} suspicious pair(s) above {int(req.threshold * 100)}% similarity." if flagged else "No exact copies or high-similarity pairs detected.")
    )
    return SimilarityCheckResponse(
        course_code=req.course_code,
        assignment_title=req.assignment_title,
        total_submissions=len(req.submissions),
        flagged_pairs=flagged,
        summary=summary,
    )


class ClassroomIntegrityAgent(BaseCampusAgent):
    """Teacher / Exam Controller / Chairman agent for CT marks & assignment integrity."""

    name = "classroom_integrity_agent"
    description = "Detects exact-copy / near-duplicate student submissions and summarizes CT marks sheets."
    allowed_roles = {"TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"}

    KEYWORDS = ("ct mark", "copy", "plagiarism", "turn in", "turn-in", "submission", "similarity", "draft")

    def can_handle(self, message: str, role: str) -> bool:
        return self.is_role_allowed(role) and any(k in message.lower() for k in self.KEYWORDS)

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        sources: list[str] = []
        try:
            sheet = await django.get_ct_marks("2023-24", "CSE2205")
            sources.append("/api/ct-marks/?session=2023-24&course=CSE2205")
            entries = sheet.get("entries", [])
            entered = sum(1 for e in entries if e.get("total_marks") is not None)
            reply = (
                f"**Classroom & CT Marks Summary ({sheet.get('course_code')} • {sheet.get('session_name')}):**\n"
                f"- Sheet Status: **{sheet.get('status')}** ({entered}/{len(entries)} students graded)\n"
                f"- Exact-Copy Detector API is live at `POST /ai/analyze/similarity` (SHA-256 + 3-gram Jaccard).\n"
                f"- Open `/marks` to enter marks, publish to students, or export the official MBSTU CT Marks PDF."
            )
        except Exception:
            reply = (
                "Classroom Integrity Agent is ready! Use `POST /ai/analyze/similarity` to detect exact copies "
                "or open `/marks` to manage Draft → Publish CT marks."
            )
        return AgentExecutionResult(reply=reply, agent_name=self.name, data_sources=sources, context_for_llm=reply)
