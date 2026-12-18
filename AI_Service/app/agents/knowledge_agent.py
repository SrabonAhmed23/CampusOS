import re
from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.tools.django_client import DjangoAPIClient

CODE_RE = re.compile(r"\b([A-Z]{2,4})[- ]?(\d{4})\b", re.IGNORECASE)


class KnowledgeHubAgent(BaseCampusAgent):
    """Searches the live Central Knowledge Hub (44+ real MBSTU CSE PYQs, Senior Notes,
    Lecture Slides, CT Questions, and Who-Taught-What teacher records).
    """

    name = "knowledge_hub_agent"
    description = "Searches real MBSTU CSE PYQs, Senior Notes (Hadi Vai, Taha Vai, Sajib Vai), Lecture Slides & Who-Taught-What."
    allowed_roles = {"ALL"}

    KEYWORDS = (
        "pyq", "previous year", "question", "note", "senior", "slide", "lecture",
        "who taught", "hadi", "sajib", "taha", "book", "cover page", "routine", "knowledge",
    )

    def can_handle(self, message: str, role: str) -> bool:
        low = message.lower()
        return any(k in low for k in self.KEYWORDS)

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        code_m = CODE_RE.search(message)
        query = f"{code_m.group(1).upper()}{code_m.group(2)}" if code_m else None
        if not query:
            for token in ("hadi", "sajib", "taha", "nasir", "sazzad", "shisir", "mahfuz", "mahbuba", "routine", "cover"):
                if token in message.lower():
                    query = token
                    break

        try:
            items = await django.list_knowledge(q=query)
            source = f"/api/knowledge/{'?q=' + query if query else ''}"
        except Exception as exc:
            return AgentExecutionResult(
                reply=f"Could not query Knowledge Hub right now: {exc}",
                agent_name=self.name,
            )

        if not items:
            return AgentExecutionResult(
                reply=f"No Knowledge Hub resources matched `{query or message}`. Browse all 44+ real resources at `/knowledge`.",
                agent_name=self.name,
                data_sources=[source],
            )

        top = items[:5]
        bullets = "\n".join(
            f"- **[{it['semester_code']} • {it['course_code']}] {it['title']}** ({it['resource_type']}) — Taught by *{it['teacher_name'] or 'CSE Faculty'}*, Contributor: {it['contributor']}"
            for it in top
        )
        extra = f"\n\n*(Showing top 5 of {len(items)} matching items — open `/knowledge` to download or view full PDFs.)*" if len(items) > 5 else ""
        reply = f"Found **{len(items)}** real MBSTU CSE Knowledge Hub resource(s):\n{bullets}{extra}"
        return AgentExecutionResult(reply=reply, agent_name=self.name, data_sources=[source], context_for_llm=reply)
