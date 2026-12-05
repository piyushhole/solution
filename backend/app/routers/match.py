"""Skill matching endpoint."""

from functools import lru_cache
import logging

from fastapi import APIRouter, Depends

from app.schemas.match import MatchRequest, MatchResponse
from app.services.extractor import SkillExtractor
from app.services.matcher import match_resume_to_job
from app.services.taxonomy import get_default_taxonomy

logger = logging.getLogger("hiretrack.match")

router = APIRouter(tags=["matching"])


@lru_cache(maxsize=1)
def get_skill_extractor() -> SkillExtractor:
    """Build and cache the default deterministic skill extractor."""
    return SkillExtractor(get_default_taxonomy())


@router.post("/match", response_model=MatchResponse)
def evaluate_match(
    payload: MatchRequest,
    extractor: SkillExtractor = Depends(get_skill_extractor),
) -> MatchResponse:
    """Evaluate deterministic skill coverage between resume text and a job description."""
    result = match_resume_to_job(
        resume_text=payload.resume_text,
        job_description=payload.job_description,
        extractor=extractor,
    )
    # Privacy requirement: never log raw resume text or job description content.
    logger.info(
        "match_evaluated status=%s resume_chars=%d jd_chars=%d matched=%d total_job=%d additional=%d",
        result.status,
        len(payload.resume_text),
        len(payload.job_description),
        result.summary.matched_job_skills_count,
        result.summary.total_job_skills_count,
        len(result.additional_skills),
    )
    return result
