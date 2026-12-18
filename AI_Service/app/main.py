from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.schemas import (
    AgentCatalogItem,
    CGPAPlannerRequest,
    CGPAPlannerResponse,
    ChatRequest,
    ChatResponse,
    SimilarityCheckRequest,
    SimilarityCheckResponse,
)
from app.tools.django_client import DjangoAPIClient
from app.agents.copilot import CampusCopilotFacade
from app.agents.classroom_integrity_agent import analyze_submissions

app = FastAPI(
    title="CampusOS AI Agent Service",
    description="Role-aware Multi-Agent Copilot, Classroom Copy Detector & Credit-Weighted CGPA Planner for MBSTU.",
    version="1.0.0",
)

origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

copilot = CampusCopilotFacade()


@app.get("/ai/health")
async def health():
    return {
        "status": "ok",
        "service": "CampusOS AI Agent Service",
        "version": "1.0.0",
        "registered_agents": len(copilot.agents),
        "gemini_configured": bool(
            settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here"
        ),
    }


@app.get("/ai/agents", response_model=list[AgentCatalogItem])
async def list_agents():
    """Return the OOP Strategy catalog of all registered CampusOS specialist agents."""
    return copilot.list_catalog()


@app.post("/ai/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest, authorization: str | None = Header(default=None)):
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization Bearer token")

    django = DjangoAPIClient(bearer_token=authorization)
    try:
        user = await django.get_current_user()
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Token verification with Django failed: {exc}")

    return await copilot.handle_message(payload.message, user, django)


@app.post("/ai/analyze/similarity", response_model=SimilarityCheckResponse)
async def check_similarity(payload: SimilarityCheckRequest):
    """Exact-copy (SHA-256) and near-duplicate (3-gram Jaccard) detector for Smart Classroom submissions."""
    return analyze_submissions(payload)


@app.post("/ai/analyze/cgpa", response_model=CGPAPlannerResponse)
async def plan_cgpa(payload: CGPAPlannerRequest):
    """Credit-weighted MBSTU CGPA & Alumni Graduation Credit Planner."""
    total_points = payload.current_earned_credits * payload.current_cgpa
    total_credits = payload.current_earned_credits

    for course in payload.planned_courses:
        if course.expected_gp > 0:
            total_points += course.credit * course.expected_gp
            total_credits += course.credit

    projected_cgpa = round(total_points / total_credits, 2) if total_credits > 0 else 0.0
    remaining = round(max(0.0, payload.required_graduation_credits - total_credits), 2)
    eligible = remaining <= 0.0

    if eligible:
        advice = f"Projected CGPA: {projected_cgpa:.2f}. You will meet the {payload.required_graduation_credits:.2f} credit requirement for Alumni eligibility!"
    else:
        advice = f"Projected CGPA: {projected_cgpa:.2f}. You will need {remaining:.2f} more earned credits to become eligible for MBSTU Alumni status."

    return CGPAPlannerResponse(
        projected_cgpa=projected_cgpa,
        projected_earned_credits=round(total_credits, 2),
        remaining_credits_for_alumni=remaining,
        eligible_after_semester=eligible,
        advice=advice,
    )
