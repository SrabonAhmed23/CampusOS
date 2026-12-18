import re
from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.tools.django_client import DjangoAPIClient

COURSE_CODE_RE = re.compile(r"\b([A-Z]{2,4})[- ]?(\d{4})\b", re.IGNORECASE)
SEMESTER_RE = re.compile(r"\b([1-4]Y[1-2]S)\b", re.IGNORECASE)


class AcademicAdvisorAgent(BaseCampusAgent):
    """Handles CGPA analysis, graduation/Alumni credit tracking, Admit Card status,
    and official MBSTU CSE Syllabus (65 courses, credits, prerequisites).
    """

    name = "academic_advisor_agent"
    description = "CGPA & credit-weighted advisor, Alumni credit tracker, Admit Card status & 65-course MBSTU CSE Syllabus lookup."
    allowed_roles = {"ALL"}

    KEYWORDS = (
        "cgpa", "gpa", "credit", "alumni", "admit", "syllabus", "course",
        "prerequisite", "prereq", "backlog", "result", "semester", "1y1s",
        "1y2s", "2y1s", "2y2s", "3y1s", "3y2s",
    )

    def can_handle(self, message: str, role: str) -> bool:
        low = message.lower()
        return bool(COURSE_CODE_RE.search(message) or SEMESTER_RE.search(message) or any(k in low for k in self.KEYWORDS))

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        low = message.lower()
        sources: list[str] = []
        lines: list[str] = []

        # 1. Specific course code lookup (e.g. CSE2205 or CSE-3101)
        code_match = COURSE_CODE_RE.search(message)
        sem_match = SEMESTER_RE.search(message)
        if code_match:
            norm_code = f"{code_match.group(1).upper()}{code_match.group(2)}"
            try:
                courses = await django.list_courses(q=norm_code)
                sources.append(f"/api/courses/?q={norm_code}")
                if courses:
                    c = courses[0]
                    prereq = c.get("prerequisite") or "None"
                    lines.append(
                        f"**{c['code']} — {c['title']}** ({c['semester_code']}, {c['course_type']})\n"
                        f"- Credit Hours: {c['credit']} (Theory: {c['theory_hours']}h / Lab: {c['lab_hours']}h)\n"
                        f"- Prerequisite: {prereq}\n"
                        f"- Offering Department: {c['offering_department']}"
                    )
            except Exception:
                pass
        elif sem_match:
            sem = sem_match.group(1).upper()
            try:
                courses = await django.list_courses(semester=sem)
                sources.append(f"/api/courses/?semester={sem}")
                if courses:
                    total_cr = sum(float(c["credit"]) for c in courses)
                    course_list = ", ".join(f"{c['code']} ({c['title']})" for c in courses[:8])
                    more = f" (+{len(courses) - 8} more)" if len(courses) > 8 else ""
                    lines.append(
                        f"**MBSTU CSE {sem} Official Syllabus** — {len(courses)} courses, **{total_cr:.2f} total credits**:\n"
                        f"{course_list}{more}"
                    )
            except Exception:
                pass

        # 2. Student personal academic profile insights (CGPA, Alumni credit gap, Admit Card)
        sp = user.get("student_profile_data")
        if sp and any(k in low for k in ("cgpa", "gpa", "credit", "alumni", "admit", "backlog", "result", "my")):
            sources.append("/api/auth/me/")
            earned = float(sp.get("total_earned_credit", 0))
            required = float(sp.get("required_credits", 160))
            remaining = max(0.0, required - earned)
            admit_state = (
                "Approved (Ready to Print)"
                if sp.get("admit_card_approved")
                else f"Rejected ({sp.get('admit_card_rejection_comment')})"
                if sp.get("admit_card_rejected")
                else "Locked (Pending Chairman/Register Approval)"
            )
            lines.append(
                f"**Academic Summary for {user.get('full_name')} ({sp.get('student_id')}, {sp.get('batch_label') or sp.get('session_name')})**:\n"
                f"- Latest CGPA: **{float(sp.get('latest_cgpa', 0)):.2f}** | Average CGPA: **{float(sp.get('average_cgpa', 0)):.2f}**\n"
                f"- Credits Earned: **{earned:.2f} / {required:.2f}** ({remaining:.2f} credits remaining for Alumni eligibility)\n"
                f"- Current Admit Card: **{admit_state}**"
            )

        if not lines:
            try:
                all_courses = await django.list_courses()
                sources.append("/api/courses/")
                lines.append(
                    f"MBSTU CSE Syllabus currently indexes **{len(all_courses)} official courses** across 1Y1S–3Y2S. "
                    f"Ask about any course code (e.g. `CSE2205`, `CSE3101`) or semester (e.g. `2Y2S`)."
                )
            except Exception:
                lines.append("Ask me about any MBSTU CSE course code (e.g. CSE2205), semester (1Y1S–3Y2S), or your CGPA & Alumni credit progress.")

        reply = "\n\n".join(lines)
        return AgentExecutionResult(reply=reply, agent_name=self.name, data_sources=sources, context_for_llm=reply)
