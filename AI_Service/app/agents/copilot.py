from typing import Any
from app.config import settings
from app.agents.base import BaseCampusAgent
from app.agents.academic_advisor import AcademicAdvisorAgent
from app.agents.knowledge_agent import KnowledgeHubAgent
from app.agents.faculty_hall_agent import FacultyAndHallAgent
from app.agents.classroom_integrity_agent import ClassroomIntegrityAgent
from app.agents.governance_agent import GovernanceSummaryAgent
from app.schemas import AgentCatalogItem
from app.tools.django_client import DjangoAPIClient

ROLE_CAPABILITIES: dict[str, list[str]] = {
    "STUDENT": ["Academic & CGPA Advisor", "65-Course MBSTU Syllabus Lookup", "Knowledge Hub (PYQ/Notes/Slides)", "Faculty & 7 Halls Directory"],
    "TEACHER": ["Classroom Integrity & Copy Detector", "CT Marks Summary", "Knowledge Hub", "65-Course Syllabus Lookup"],
    "EXAM_CONTROLLER": ["Batch Pre-Approval Queue Summary", "CT Marks & Classroom Integrity", "Academic Advisor"],
    "LIBRARIAN": ["Seminar Library Support", "Knowledge Hub Search", "Faculty Directory"],
    "REGISTRAR": ["Governance & Registration Queue", "ID Card Corrections Queue", "Admit Card Tracking"],
    "ALUMNI": ["Alumni Network & Credit Status", "Knowledge Hub Contributions", "Faculty & Halls Directory"],
    "CHAIRMAN": ["Governance & Weekly Admin Audit Summary", "Classroom Integrity", "Academic & Syllabus Advisor"],
    "HALL_PROVOST": ["Residential Hall Directory", "Student Support"],
    "SUPER_ADMIN": ["Full System Governance Queue", "All Specialist Agents", "Audit & Compliance"],
}


class CampusCopilotFacade:
    """Facade + Strategy Router over 5 specialist CampusOS AI agents.

    1. Routes the user's message to the best-matching role-authorized specialist agent.
    2. Calls live Django APIs using the user's own JWT (zero privilege escalation).
    3. Optionally refines the grounded response with Gemini when GEMINI_API_KEY is configured.
    """

    def __init__(self) -> None:
        self.agents: list[BaseCampusAgent] = [
            GovernanceSummaryAgent(),
            ClassroomIntegrityAgent(),
            KnowledgeHubAgent(),
            FacultyAndHallAgent(),
            AcademicAdvisorAgent(),
        ]

    def list_catalog(self) -> list[AgentCatalogItem]:
        return [
            AgentCatalogItem(
                name=a.name,
                description=a.description,
                allowed_roles=sorted(a.allowed_roles),
                pattern="Strategy (BaseCampusAgent)",
            )
            for a in self.agents
        ]

    def _select_agent(self, message: str, role: str) -> BaseCampusAgent | None:
        for agent in self.agents:
            if agent.can_handle(message, role):
                return agent
        return None

    async def handle_message(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> dict[str, Any]:
        role = user.get("role", "STUDENT")
        name = user.get("full_name") or user.get("username", "User")
        capabilities = ROLE_CAPABILITIES.get(role, ["General Campus Assistant"])

        chosen = self._select_agent(message, role)
        grounded_reply = ""
        agent_used = "campus_copilot_router"
        data_sources: list[str] = []
        actions: list[dict[str, str]] = []
        follow_up_options: list[str] = []

        if chosen:
            exec_result = await chosen.execute(message, user, django)
            grounded_reply = exec_result.reply
            agent_used = exec_result.agent_name
            data_sources = exec_result.data_sources
            actions = exec_result.actions
            follow_up_options = exec_result.follow_up_options

        # Optional Gemini enrichment grounded on live Django data
        if settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here":
            try:
                from google import genai
                client = genai.Client(api_key=settings.gemini_api_key)
                prompt = (
                    f"You are CampusOS Copilot for the Dept. of CSE, MBSTU.\n"
                    f"User: {name} (Role: {role}). Allowed capabilities: {', '.join(capabilities)}.\n"
                    f"Never claim to perform actions outside this role.\n"
                    f"Live grounded data from CampusOS backend:\n{grounded_reply or 'None'}\n\n"
                    f"User question: {message}\n"
                    f"Answer concisely using the grounded data above."
                )
                result = client.models.generate_content(model=settings.gemini_model, contents=prompt)
                return {
                    "reply": result.text or grounded_reply,
                    "role": role,
                    "agent_used": f"{agent_used}+gemini",
                    "allowed_capabilities": capabilities,
                    "data_sources": data_sources,
                    "actions": actions,
                    "follow_up_options": follow_up_options,
                }
            except Exception:
                # Fall back seamlessly to our deterministic grounded specialist agent reply
                pass

        if grounded_reply:
            return {
                "reply": grounded_reply,
                "role": role,
                "agent_used": agent_used,
                "allowed_capabilities": capabilities,
                "data_sources": data_sources,
                "actions": actions,
                "follow_up_options": follow_up_options,
            }

        return {
            "reply": (
                f"Hi {name} ({role})! CampusOS Multi-Agent Copilot is online with 5 specialist agents.\n"
                f"Your role has access to: {', '.join(capabilities)}.\n"
                f"Try asking: *'What is CSE2205?'*, *'Show 2Y2S syllabus'*, *'Find Taha Vai 2nd year 1st sem notes'*, "
                f"*'Who is the CSE Chairman?'*, or *'Check my CGPA & Admit Card status'*."
            ),
            "role": role,
            "agent_used": "campus_copilot_welcome",
            "allowed_capabilities": capabilities,
            "data_sources": [],
            "actions": [],
            "follow_up_options": [],
        }
