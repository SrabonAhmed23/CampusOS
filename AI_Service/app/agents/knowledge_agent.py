import re
from difflib import SequenceMatcher
from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.config import settings
from app.tools.django_client import DjangoAPIClient

CODE_RE = re.compile(r"\b([A-Z]{2,4})[- ]?(\d{4})\b", re.IGNORECASE)
SEM_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(1y1s|1[-.]1|1st\s*year\s*1st\s*sem)", re.IGNORECASE), "1Y1S"),
    (re.compile(r"\b(1y2s|1[-.]2|1st\s*year\s*2nd\s*sem)", re.IGNORECASE), "1Y2S"),
    (re.compile(r"\b(2y1s|2[-.]1|2nd\s*year\s*1st\s*sem)", re.IGNORECASE), "2Y1S"),
    (re.compile(r"\b(2y2s|2[-.]2|2nd\s*year\s*2nd\s*sem)", re.IGNORECASE), "2Y2S"),
    (re.compile(r"\b(3y1s|3[-.]1|3rd\s*year\s*1st\s*sem)", re.IGNORECASE), "3Y1S"),
    (re.compile(r"\b(3y2s|3[-.]2|3rd\s*year\s*2nd\s*sem)", re.IGNORECASE), "3Y2S"),
]
BATCH_RE = re.compile(r"\b(1[7-9]|2[0-5])(?:st|nd|rd|th)?\s*batch\b|\b(20\d{2}-\d{2})\b", re.IGNORECASE)
IGNORED_WORDS = {
    "need", "want", "give", "show", "find", "download", "browse", "note", "notes",
    "slide", "slides", "pyq", "pyqs", "question", "questions", "from", "with", "about",
    "year", "semester", "sem", "vai", "bhai", "apu", "sir", "mam", "please", "the", "for",
    "course", "all", "get", "me", "my", "1st", "2nd", "3rd", "4th", "batch", "session",
}


def _fuzzy_score(query_token: str, candidate_text: str) -> float:
    q = query_token.lower()
    cand_words = re.findall(r"[a-z0-9]+", candidate_text.lower())
    best = 0.0
    for w in cand_words:
        if q == w:
            return 1.0
        if len(q) >= 3 and (q in w or w in q):
            best = max(best, 0.88)
        ratio = SequenceMatcher(None, q, w).ratio()
        if ratio > best:
            best = ratio
    return best


def match_knowledge_items(message: str, all_items: list[dict[str, Any]]) -> dict[str, Any]:
    """Fuzzy-matches student/user query (tolerates spelling mistakes like 'taaha vai' or 'haddi vai')
    against Knowledge Hub items and detects when disambiguation (semester/batch) is needed.
    """
    detected_sem = None
    for pat, sem_code in SEM_PATTERNS:
        if pat.search(message):
            detected_sem = sem_code
            break

    code_m = CODE_RE.search(message)
    detected_code = f"{code_m.group(1).upper()}{code_m.group(2)}" if code_m else None

    batch_m = BATCH_RE.search(message)
    detected_batch = batch_m.group(0) if batch_m else None

    query_tokens = [
        t for t in re.findall(r"[a-zA-Z]{3,}", message.lower()) if t not in IGNORED_WORDS
    ]

    scored: list[tuple[float, dict[str, Any]]] = []
    for it in all_items:
        if detected_sem and it.get("semester_code", "").upper() != detected_sem:
            continue
        if detected_code and it.get("course_code", "").upper() != detected_code:
            continue
        if detected_batch:
            b_text = f"{it.get('batch_label', '')} {it.get('contributor', '')}".lower()
            digits = re.findall(r"\d+", detected_batch)
            if digits and not any(d in b_text for d in digits):
                continue

        if not query_tokens:
            scored.append((0.95, it))
            continue

        haystack = " ".join([
            str(it.get("contributor", "")),
            str(it.get("uploader_name", "")),
            str(it.get("teacher_name", "")),
            str(it.get("title", "")),
            str(it.get("course_code", "")),
            str(it.get("course_title", "")),
        ])
        token_scores = [_fuzzy_score(tok, haystack) for tok in query_tokens]
        avg_score = sum(token_scores) / len(token_scores)
        max_score = max(token_scores)
        # Accept strong fuzzy matches (>= 0.68 handles 1-2 character spelling mistakes!)
        if max_score >= 0.72 and avg_score >= 0.58:
            scored.append((avg_score, it))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    matched = [it for _, it in scored]

    # Check if multiple distinct batches/contributors or semesters matched without disambiguation
    distinct_contributors = sorted({it.get("contributor", "") for it in matched if it.get("contributor")})
    distinct_semesters = sorted({it.get("semester_code", "") for it in matched if it.get("semester_code")})

    needs_disambiguation = False
    follow_ups: list[str] = []
    disambig_note = ""

    if len(distinct_contributors) > 1 and not detected_batch and any(w in message.lower() for w in ("vai", "bhai", "apu", "senior")):
        needs_disambiguation = True
        follow_ups = [f"{c} {detected_sem or ''}".strip() for c in distinct_contributors[:4]]
        disambig_note = (
            f"I found multiple contributors matching your query ({', '.join(distinct_contributors[:4])}). "
            f"Which senior / batch do you want?"
        )
    elif len(distinct_semesters) > 1 and not detected_sem and len(matched) > 3:
        needs_disambiguation = True
        follow_ups = [f"{message.strip()} {s}" for s in distinct_semesters[:4]]
        disambig_note = (
            f"I found matching notes across multiple semesters ({', '.join(distinct_semesters)}). "
            f"Which semester do you need?"
        )

    return {
        "matched": matched,
        "detected_sem": detected_sem,
        "detected_code": detected_code,
        "needs_disambiguation": needs_disambiguation,
        "disambig_note": disambig_note,
        "follow_ups": follow_ups,
    }


class KnowledgeHubAgent(BaseCampusAgent):
    """Fuzzy-searching & disambiguating Central Knowledge Hub agent.
    Handles spelling mistakes (e.g. 'Taaha vai 2nd year 2nd sem note'), asks clarifying
    batch/semester questions when ambiguous, and returns direct Download/Browse links!
    """

    name = "knowledge_hub_agent"
    description = "Fuzzy-searches PYQs, Senior Notes (Hadi Vai, Taha Vai, Sajib Vai), Slides & returns direct download/browse links."
    allowed_roles = {"ALL"}

    KEYWORDS = (
        "pyq", "previous year", "question", "note", "senior", "slide", "lecture",
        "who taught", "hadi", "sajib", "taha", "vai", "bhai", "book", "cover page", "routine", "knowledge",
    )

    def can_handle(self, message: str, role: str) -> bool:
        low = message.lower()
        return any(k in low for k in self.KEYWORDS)

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        try:
            all_items = await django.list_knowledge()
        except Exception as exc:
            return AgentExecutionResult(
                reply=f"Could not query Knowledge Hub right now: {exc}",
                agent_name=self.name,
            )

        res = match_knowledge_items(message, all_items)
        matched = res["matched"]
        api_base = settings.django_api_base_url.rstrip("/")

        if not matched:
            return AgentExecutionResult(
                reply=(
                    f"I couldn't find an exact match for *\"{message}\"* in the Knowledge Hub. "
                    f"Try specifying a course code (like `CSE2205`), semester (`2Y2S`), or senior name (`Hadi Vai`, `Taha Vai`, `Sajib Vai`)."
                ),
                agent_name=self.name,
                data_sources=["/api/knowledge/"],
                actions=[{"label": "Browse Full Knowledge Hub", "url": "/knowledge", "kind": "browse"}],
            )

        top = matched[:5]
        bullets = "\n".join(
            f"- **[{it['semester_code']} • {it['course_code']}] {it['title']}** ({it['resource_type']}) — Contributor: *{it['contributor']}* ({it['batch_label']})"
            for it in top
        )

        actions: list[dict[str, str]] = []
        for it in top[:3]:
            if it.get("has_local_file"):
                actions.append({
                    "label": f"Download: {it['course_code']} — {it['title'][:36]}",
                    "url": f"{api_base}/knowledge/{it['id']}/open/",
                    "kind": "download",
                })
            elif it.get("zip_bundle_id"):
                actions.append({
                    "label": f"Download ZIP: {it['title'][:36]}",
                    "url": f"{api_base}/knowledge/zip/{it['zip_bundle_id']}/download/",
                    "kind": "download",
                })
        actions.append({"label": "Open in Knowledge Hub", "url": "/knowledge", "kind": "browse"})

        prefix = f"{res['disambig_note']}\n\nHere are the closest matches right now:\n" if res["needs_disambiguation"] else f"Found **{len(matched)}** matching resource(s) (with typo-tolerant search):\n"
        reply = f"{prefix}{bullets}"

        return AgentExecutionResult(
            reply=reply,
            agent_name=self.name,
            data_sources=["/api/knowledge/"],
            context_for_llm=reply,
            actions=actions,
            follow_up_options=res["follow_ups"],
        )
