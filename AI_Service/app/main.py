from fastapi import Cookie, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.schemas import (
    AgentCatalogItem,
    CGPAPlannerRequest,
    CGPAPlannerResponse,
    ChatRequest,
    ChatResponse,
    DocumentIngestResponse,
    LibraryPurchasePlanResponse,
    NoticeDraftRequest,
    NoticeDraftResponse,
    ResultExtractResponse,
    SimilarityCheckRequest,
    SimilarityCheckResponse,
    StudyTutorRequest,
    StudyTutorResponse,
)
from app.tools.django_client import DjangoAPIClient
from app.agents.copilot import CampusCopilotFacade
from app.agents.classroom_integrity_agent import analyze_submissions
from app.agents.notice_agent import draft_targeted_notice
from app.agents.study_tutor_agent import run_study_tutor
from app.agents.result_extractor_agent import extract_result_pdf
from app.agents.library_agent import build_library_purchase_plan
from app.services.document_ingestor import ingest_pdf_bytes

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
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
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


def _resolve_bearer(authorization: str | None, campusos_access: str | None) -> str | None:
    if authorization:
        return authorization
    if campusos_access:
        return f"Bearer {campusos_access}"
    return None


@app.post("/ai/chat", response_model=ChatResponse)
async def chat(
    payload: ChatRequest,
    authorization: str | None = Header(default=None),
    campusos_access: str | None = Cookie(default=None),
):
    token = _resolve_bearer(authorization, campusos_access)
    if not token:
        raise HTTPException(status_code=401, detail="Missing authentication credentials")

    django = DjangoAPIClient(bearer_token=token)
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


@app.post("/ai/documents/ingest", response_model=DocumentIngestResponse)
async def ingest_document(file: UploadFile = File(...)):
    """Sprint 2 PDF/Document Ingestion Pipeline: extracts text, detects MBSTU course/semester,
    splits into overlapping RAG chunks, and extracts top keywords + summary.
    """
    fname = (file.filename or "document.pdf").lower()
    if not (fname.endswith(".pdf") or fname.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Only .pdf or .txt files are allowed.")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(raw) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 25MB limit.")
    if fname.endswith(".pdf") and not raw.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Invalid PDF file signature.")
    try:
        return ingest_pdf_bytes(raw, file.filename or "document.pdf")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse PDF: {exc}")


@app.post("/ai/notices/draft", response_model=NoticeDraftResponse)
async def draft_notice(payload: NoticeDraftRequest):
    """Sprint 2 Targeted Notice Polisher & Audience Recommender Agent."""
    return draft_targeted_notice(payload.raw_text, payload.author_role)


@app.post("/ai/tutor/ask", response_model=StudyTutorResponse)
async def study_tutor(
    payload: StudyTutorRequest,
    authorization: str | None = Header(default=None),
    campusos_access: str | None = Cookie(default=None),
):
    """Grounded MBSTU Study Tutor + PYQ Topic Heatmap + Day-by-Day Exam Prep Planner."""
    token = _resolve_bearer(authorization, campusos_access)
    django = DjangoAPIClient(bearer_token=token) if token else None
    return await run_study_tutor(payload.course_code, payload.question, payload.days_until_exam, django)


@app.post("/ai/results/extract", response_model=ResultExtractResponse)
async def extract_results(file: UploadFile = File(...)):
    """Exam Controller AI Result Extraction Agent (PDF/CSV/TXT -> structured draft + validation report)."""
    fname = (file.filename or "result.pdf").lower()
    if not (fname.endswith(".pdf") or fname.endswith(".csv") or fname.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Only .pdf, .csv, or .txt result files are allowed.")
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded result file is empty.")
    if len(raw) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Result file exceeds 25MB limit.")
    if fname.endswith(".pdf") and not raw.startswith(b"%PDF-"):
        raise HTTPException(status_code=400, detail="Invalid PDF file signature.")
    try:
        return extract_result_pdf(raw, file.filename or "result.pdf")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not extract results: {exc}")


@app.post("/ai/library/purchase-plan", response_model=LibraryPurchasePlanResponse)
async def library_purchase_plan(
    authorization: str | None = Header(default=None),
    campusos_access: str | None = Cookie(default=None),
):
    """Seminar Librarian AI Agent: prioritizes unavailable book requests by unique-ID student upvotes."""
    token = _resolve_bearer(authorization, campusos_access)
    if not token:
        raise HTTPException(status_code=401, detail="Missing authentication credentials")
    django = DjangoAPIClient(bearer_token=token)
    return await build_library_purchase_plan(django)
