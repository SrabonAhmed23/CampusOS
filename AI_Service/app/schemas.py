from typing import Any
from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, description="User query to CampusOS Copilot")


class ChatResponse(BaseModel):
    reply: str
    role: str
    agent_used: str
    allowed_capabilities: list[str]
    data_sources: list[str] = Field(default_factory=list)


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
