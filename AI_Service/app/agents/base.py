from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any
from app.tools.django_client import DjangoAPIClient


@dataclass
class AgentExecutionResult:
    reply: str
    agent_name: str
    data_sources: list[str] = field(default_factory=list)
    context_for_llm: str = ""
    actions: list[dict[str, str]] = field(default_factory=list)
    follow_up_options: list[str] = field(default_factory=list)


class BaseCampusAgent(ABC):
    """Abstract Strategy base class for all specialist CampusOS AI agents.

    Enforces OOP encapsulation & role-based access control before any tool call.
    """

    name: str = "base_agent"
    description: str = ""
    allowed_roles: set[str] = {"ALL"}

    def is_role_allowed(self, role: str) -> bool:
        return "ALL" in self.allowed_roles or role in self.allowed_roles

    @abstractmethod
    def can_handle(self, message: str, role: str) -> bool:
        """Return True if this specialist agent should handle the user's message."""

    @abstractmethod
    async def execute(
        self, message: str, user: dict[str, Any], django: DjangoAPIClient
    ) -> AgentExecutionResult:
        """Fetch live role-scoped data from Django and produce a structured response."""
