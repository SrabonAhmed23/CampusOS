from typing import Any
from app.tools.django_client import DjangoAPIClient


async def build_library_purchase_plan(django: DjangoAPIClient) -> dict[str, Any]:
    """Seminar Librarian AI Agent: ranks unavailable/never-purchased book requests
    by unique-ID student upvotes and outputs a prioritized procurement plan.
    """
    try:
        requests = await django._get("/library/requests/")
    except Exception:
        requests = []

    ranked = sorted(requests, key=lambda r: int(r.get("votes", 0)), reverse=True)
    recommendations: list[dict[str, Any]] = []
    for idx, r in enumerate(ranked, start=1):
        votes = int(r.get("votes", 0))
        if votes >= 10:
            priority = "HIGH"
            copies = 5
            reason = f"High verified student demand ({votes} unique-ID upvotes) — recommend immediate purchase."
        elif votes >= 4:
            priority = "MEDIUM"
            copies = 3
            reason = f"Moderate student demand ({votes} unique-ID upvotes) — include in next semester budget."
        else:
            priority = "LOW"
            copies = 1
            reason = f"Early request ({votes} upvote(s)) — monitor for additional student upvotes."
        recommendations.append({
            "rank": idx,
            "title": r.get("title", "Untitled Book"),
            "votes": votes,
            "priority": priority,
            "recommended_copies": copies,
            "justification": reason,
        })

    return {
        "total_requests_analyzed": len(recommendations),
        "high_priority_count": sum(1 for x in recommendations if x["priority"] == "HIGH"),
        "recommendations": recommendations,
        "summary": (
            f"Analyzed {len(recommendations)} Seminar Library book request(s). "
            f"{sum(1 for x in recommendations if x['priority'] == 'HIGH')} marked HIGH priority for immediate procurement."
        ),
    }
