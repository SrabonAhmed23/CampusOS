from typing import Any
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, description="User query to CampusOS Copilot")


class ChatAction(BaseModel):
    label: str
    url: str
    kind: str = "link"  # download | browse | clarify


class ChatResponse(BaseModel):
    reply: str
    role: str
    agent_used: str
    allowed_capabilities: list[str]
    data_sources: list[str] = Field(default_factory=list)
    actions: list[ChatAction] = Field(default_factory=list)
    follow_up_options: list[str] = Field(default_factory=list)


class SubmissionItem(BaseModel):
    student_id: str
    content: str


class SimilarityCheckRequest(BaseModel):
    course_code: str = "CSE2205"
    assignment_title: str = "Assignment"
    submissions: list[SubmissionItem] = Field(default_factory=list)
    threshold: float = Field(default=0.75, ge=0.1, le=1.0)


class SimilarityMatch(BaseModel):
    student_a: str
    student_b: str
    similarity: float
    match_type: str  # EXACT_COPY | HIGH_SIMILARITY


class SimilarityCheckResponse(BaseModel):
    course_code: str
    assignment_title: str
    total_submissions: int
    flagged_pairs: list[SimilarityMatch]
    summary: str


class PlannedCourse(BaseModel):
    code: str
    credit: float
    expected_gp: float = Field(..., ge=0.0, le=4.0)


class CGPAPlannerRequest(BaseModel):
    current_earned_credits: float = Field(..., ge=0.0)
    current_cgpa: float = Field(..., ge=0.0, le=4.0)
    required_graduation_credits: float = Field(default=160.0, gt=0.0)
    planned_courses: list[PlannedCourse] = Field(default_factory=list)


class CGPAPlannerResponse(BaseModel):
    projected_cgpa: float
    projected_earned_credits: float
    remaining_credits_for_alumni: float
    eligible_after_semester: bool
    advice: str


class AgentCatalogItem(BaseModel):
    name: str
    description: str
    allowed_roles: list[str]
    pattern: str = "Strategy"
    extra: dict[str, Any] = Field(default_factory=dict)


class NoticeDraftRequest(BaseModel):
    raw_text: str = Field(..., min_length=3)
    author_role: str = "REGISTRAR"


class NoticeDraftResponse(BaseModel):
    suggested_title: str
    polished_body: str
    recommended_target_role: str
    recommended_program: str
    recommended_session: str
    used_gemini: bool = False


class DocumentIngestResponse(BaseModel):
    filename: str
    page_count: int
    character_count: int
    chunk_count: int
    detected_course: str
    detected_semester: str
    keywords: list[str]
    summary: str
    sample_chunks: list[str]


class StudyTutorRequest(BaseModel):
    course_code: str = "CSE2205"
    question: str = Field(..., min_length=2)
    days_until_exam: int = Field(default=4, ge=1, le=14)


class StudyTutorResponse(BaseModel):
    course_code: str
    course_title: str
    semester_code: str
    answer: str
    pyq_heatmap: list[dict[str, Any]]
    exam_prep_plan: list[str]
    citations: list[dict[str, str]]
    used_gemini: bool = False


class ResultExtractResponse(BaseModel):
    filename: str
    page_count: int
    detected_courses: list[str]
    total_students_extracted: int
    passed_count: int
    backlog_or_fail_count: int
    anomalies: list[str]
    records: list[dict[str, Any]]
    ready_for_exam_controller_approval: bool


class LibraryPurchasePlanResponse(BaseModel):
    total_requests_analyzed: int
    high_priority_count: int
    recommendations: list[dict[str, Any]]
    summary: str
