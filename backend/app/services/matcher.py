"""Deterministic skill matching and coverage calculation."""

from app.schemas.match import ExtractedSkill, MatchResponse, MatchSummary
from app.services.extractor import SkillExtractor

COVERAGE_FORMULA = "matched_recognized_job_skills / total_recognized_job_skills * 100"
COVERAGE_DISCLAIMER = (
    "Skill coverage represents the percentage of recognized job requirements "
    "found in the resume text. It is not a hiring probability or selection prediction."
)


def _merge_aliases(job_skill: ExtractedSkill, resume_skill: ExtractedSkill) -> list[str]:
    """Combine unique observed aliases from job and resume extractions deterministically."""
    merged: list[str] = []
    seen_lower: set[str] = set()
    for token in [*job_skill.matched_aliases, *resume_skill.matched_aliases]:
        lowered = token.lower()
        if lowered not in seen_lower:
            seen_lower.add(lowered)
            merged.append(token)
    return merged


def match_resume_to_job(
    resume_text: str,
    job_description: str,
    extractor: SkillExtractor,
) -> MatchResponse:
    """Compare extracted resume skills against recognized job requirements."""
    resume_skills = extractor.extract(resume_text)
    job_skills = extractor.extract(job_description)

    resume_by_id = {skill.id: skill for skill in resume_skills}
    job_by_id = {skill.id: skill for skill in job_skills}

    matched_skills: list[ExtractedSkill] = []
    missing_skills: list[ExtractedSkill] = []

    for job_skill in job_skills:
        resume_skill = resume_by_id.get(job_skill.id)
        if resume_skill is not None:
            matched_skills.append(
                ExtractedSkill(
                    id=job_skill.id,
                    name=job_skill.name,
                    category=job_skill.category,
                    matched_aliases=_merge_aliases(job_skill, resume_skill),
                )
            )
        else:
            missing_skills.append(job_skill)

    additional_skills = [
        resume_skill for resume_skill in resume_skills if resume_skill.id not in job_by_id
    ]

    total_job_skills = len(job_skills)
    matched_count = len(matched_skills)

    if total_job_skills == 0:
        status = "insufficient_information"
        coverage_percentage: float | None = None
    else:
        status = "matched"
        coverage_percentage = round((matched_count / total_job_skills) * 100.0, 2)

    return MatchResponse(
        status=status,
        coverage_percentage=coverage_percentage,
        formula=COVERAGE_FORMULA,
        disclaimer=COVERAGE_DISCLAIMER,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        additional_skills=additional_skills,
        recognized_job_skills=job_skills,
        recognized_resume_skills=resume_skills,
        summary=MatchSummary(
            matched_job_skills_count=matched_count,
            total_job_skills_count=total_job_skills,
            total_resume_skills_count=len(resume_skills),
        ),
        taxonomy_version=extractor.taxonomy.version,
    )
