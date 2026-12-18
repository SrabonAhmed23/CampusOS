from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.tools.django_client import DjangoAPIClient


class FacultyAndHallAgent(BaseCampusAgent):
    """Provides live MBSTU CSE Faculty roster, Chairman details, and Residential Hall directory."""

    name = "faculty_hall_agent"
    description = "Answers queries about MBSTU CSE Chairman, 19 faculty members, non-departmental teachers, and 7 Residential Halls."
    allowed_roles = {"ALL"}

    KEYWORDS = (
        "chairman", "faculty", "teacher", "professor", "sir", "mam", "hall",
        "provost", "osman hadi", "mannan", "bhashani", "transport", "wheels",
    )

    def can_handle(self, message: str, role: str) -> bool:
        low = message.lower()
        return any(k in low for k in self.KEYWORDS)

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        low = message.lower()
        sources: list[str] = []
        sections: list[str] = []

        if any(k in low for k in ("hall", "provost", "osman", "mannan", "bhashani")):
            try:
                halls = await django.list_halls()
                sources.append("/api/halls/")
                hall_lines = "\n".join(
                    f"- **{h['name']}**" + (f" — Portal: {h['portal_url']}" if h.get("portal_url") else " (Coming Soon)")
                    for h in halls
                )
                sections.append(f"**MBSTU Residential Halls ({len(halls)}):**\n{hall_lines}")
            except Exception:
                pass

        if any(k in low for k in ("chairman", "faculty", "teacher", "professor", "sir", "mam")):
            try:
                faculty = await django.list_faculty("CSE")
                sources.append("/api/faculty/?department=CSE")
                chairman = next((f for f in faculty if f.get("is_chairman")), None)
                if "chairman" in low and chairman:
                    sections.append(
                        f"**Department of CSE Chairman:** {chairman['full_name']} ({chairman['designation']}) — `{chairman['email']}`"
                    )
                else:
                    matched = [f for f in faculty if any(w in f["full_name"].lower() for w in low.split() if len(w) > 3)]
                    target = matched or faculty[:6]
                    flines = "\n".join(f"- **{f['full_name']}** — {f['designation']} (`{f['email']}`)" for f in target)
                    sections.append(f"**MBSTU CSE Faculty ({len(faculty)} total):**\n{flines}")
            except Exception:
                pass

        if "transport" in low or "wheels" in low:
            sections.append("**MBSTU Campus Transport (MBSTU Wheels):** https://transport.mbstu.ac.bd/MBSTU-Wheels/SignIn")

        reply = "\n\n".join(sections) or "Ask me about the CSE Chairman, any CSE faculty member, or the 7 MBSTU Residential Halls."
        return AgentExecutionResult(reply=reply, agent_name=self.name, data_sources=sources, context_for_llm=reply)
