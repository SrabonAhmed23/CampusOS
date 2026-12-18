from typing import Any
from app.agents.base import AgentExecutionResult, BaseCampusAgent
from app.tools.django_client import DjangoAPIClient


class GovernanceSummaryAgent(BaseCampusAgent):
    """Role-restricted agent for Admin, Chairman, Departmental Register, and Batch Exam Controller.
    Summarizes pending registrations, ID card corrections, Exam Controller pre-approvals, and Weekly Admin Logs.
    """

    name = "governance_summary_agent"
    description = "Summarizes pending registrations, ID card corrections, Exam Controller pre-approvals & Weekly Admin Audit Logs."
    allowed_roles = {"SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "EXAM_CONTROLLER"}

    KEYWORDS = ("approval", "pending", "audit", "weekly log", "pre-approval", "preapproval", "correction", "governance", "queue")

    def can_handle(self, message: str, role: str) -> bool:
        return self.is_role_allowed(role) and any(k in message.lower() for k in self.KEYWORDS)

    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        try:
            data = await django.get_approvals()
        except Exception as exc:
            return AgentExecutionResult(
                reply=f"Could not fetch live governance queue: {exc}",
                agent_name=self.name,
            )

        pend_reg = len(data.get("pending_registrations", []))
        pend_id = sum(1 for x in data.get("id_correction_requests", []) if x.get("status") == "PENDING")
        pend_cr = sum(1 for x in data.get("chairman_change_requests", []) if x.get("status") == "PENDING")
        logs_cnt = len(data.get("weekly_admin_audit_logs", []))

        reply = (
            f"**Live Governance Queue ({user.get('role_display') or user.get('role')}):**\n"
            f"- Pending Student/Alumni Registrations: **{pend_reg}**\n"
            f"- Pending ID Card Corrections: **{pend_id}**\n"
            f"- Chairman Change Requests Awaiting Exam Controller Pre-Approval: **{pend_cr}**\n"
            f"- Weekly System Admin Audit Logs (Last 7 Days): **{logs_cnt}**\n\n"
            f"Open `/approvals` to approve, reject (with advisory comment), or forward items."
        )
        return AgentExecutionResult(
            reply=reply,
            agent_name=self.name,
            data_sources=["/api/auth/approvals/"],
            context_for_llm=reply,
        )
