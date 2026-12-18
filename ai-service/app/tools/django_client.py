from typing import Any
import httpx
from app.config import settings


class DjangoAPIClient:
    """Permission-aware tool wrapper.
    Forwards the logged-in user's JWT to Django so AI agents can NEVER
    exceed the user's own role permissions.
    """

    def __init__(self, bearer_token: str | None = None) -> None:
        self.base_url = settings.django_api_base_url.rstrip("/")
        self.headers: dict[str, str] = {"Accept": "application/json"}
        if bearer_token:
            token = bearer_token if bearer_token.startswith("Bearer ") else f"Bearer {bearer_token}"
            self.headers["Authorization"] = token

    async def _get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{self.base_url}{path}", headers=self.headers, params=params)
            resp.raise_for_status()
            return resp.json()

    async def get_current_user(self) -> dict[str, Any]:
        return await self._get("/auth/me/")

    async def list_courses(self, semester: str | None = None, q: str | None = None) -> list[dict[str, Any]]:
        params: dict[str, Any] = {}
        if semester:
            params["semester"] = semester
        if q:
            params["q"] = q
        return await self._get("/courses/", params=params)

    async def list_faculty(self, department: str = "CSE") -> list[dict[str, Any]]:
        return await self._get("/faculty/", params={"department": department})

    async def list_halls(self) -> list[dict[str, Any]]:
        return await self._get("/halls/")

    async def list_knowledge(
        self, semester: str | None = None, resource_type: str | None = None, q: str | None = None
    ) -> list[dict[str, Any]]:
        params: dict[str, Any] = {}
        if semester:
            params["semester"] = semester
        if resource_type:
            params["type"] = resource_type
        if q:
            params["q"] = q
        return await self._get("/knowledge/", params=params)

    async def get_ct_marks(self, session: str = "2023-24", course: str = "CSE2205") -> dict[str, Any]:
        return await self._get("/ct-marks/", params={"session": session, "course": course})

    async def get_approvals(self) -> dict[str, Any]:
        return await self._get("/auth/approvals/")
