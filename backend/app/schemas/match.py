"""Typed request and response schemas for deterministic skill matching."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MatchRequest(BaseModel):
    """Input payload for POST /api/v1/match."""

    model_config = ConfigDict(extra="forbid")

    resume_text: str = Field(
        ...,
        min_length=1,
        max_length=50_000,
        description="Candidate resume text used for deterministic skill extraction.",
    )
    job_description: str = Field(
        ...,
        min_length=1,
        max_length=50_000,
        description="Job description text used for deterministic skill extraction.",
    )

    @field_validator("resume_text", "job_description")
    @classmethod
    def validate_non_blank_text(cls, value: str) -> str:
        """Reject whitespace-only inputs after trimming outer whitespace."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Input text must not be empty or whitespace-only.")
        return cleaned


class ExtractedSkill(BaseModel):
    """Normalized skill entry extracted from input text."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(..., description="Canonical skill identifier.")
    name: str = Field(..., description="Canonical human-readable skill name.")
    category: str = Field(..., description="Taxonomy category for the skill.")
    matched_aliases: list[str] = Field(
        default_factory=list,
        description="Distinct alias tokens observed in the source text.",
    )


class MatchSummary(BaseModel):
    """Counts summarizing deterministic skill coverage."""

    model_config = ConfigDict(extra="forbid")

    matched_job_skills_count: int = Field(..., ge=0)
    total_job_skills_count: int = Field(..., ge=0)
    total_resume_skills_count: int = Field(..., ge=0)


class MatchResponse(BaseModel):
    """Typed response payload for POST /api/v1/match."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["matched", "insufficient_information"]
    coverage_percentage: float | None = Field(
        ...,
        ge=0.0,
        le=100.0,
        description=(
            "Percentage of recognized job skills present in the resume text, "
            "or null when no job requirements are recognized."
        ),
    )
    formula: str
    disclaimer: str
    matched_skills: list[ExtractedSkill]
    missing_skills: list[ExtractedSkill]
    additional_skills: list[ExtractedSkill]
    recognized_job_skills: list[ExtractedSkill]
    recognized_resume_skills: list[ExtractedSkill]
    summary: MatchSummary
    taxonomy_version: str
