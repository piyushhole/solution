"""Unit tests for deterministic skill matching and coverage calculation."""

from app.services.extractor import SkillExtractor
from app.services.matcher import match_resume_to_job


def test_partial_match_calculates_exact_coverage_and_partitions_skills(
    extractor: SkillExtractor,
) -> None:
    """Matched, missing, additional skills and coverage percentage compute accurately."""
    resume = "Skills: Python, FastAPI, SQLite, React, Docker."
    job = "Requirements: Python3, FastAPI, PostgreSQL, Kubernetes."

    result = match_resume_to_job(resume, job, extractor)

    assert result.status == "matched"
    assert result.coverage_percentage == 50.0
    assert [s.id for s in result.matched_skills] == ["fastapi", "python"]
    assert [s.id for s in result.missing_skills] == ["kubernetes", "postgresql"]
    assert [s.id for s in result.additional_skills] == ["docker", "react", "sqlite"]
    assert result.summary.matched_job_skills_count == 2
    assert result.summary.total_job_skills_count == 4
    assert result.summary.total_resume_skills_count == 5


def test_known_requirements_with_zero_matches_returns_zero_percent(
    extractor: SkillExtractor,
) -> None:
    """Recognized job skills with zero resume overlap must return 0.0% coverage."""
    resume = "Built interfaces with React, TypeScript, and Tailwind CSS."
    job = "Looking for backend skills in Java, Spring Boot, and MySQL."

    result = match_resume_to_job(resume, job, extractor)

    assert result.status == "matched"
    assert result.coverage_percentage == 0.0
    assert result.matched_skills == []
    assert [s.id for s in result.missing_skills] == ["java", "mysql", "spring_boot"]
    assert [s.id for s in result.additional_skills] == ["react", "tailwind_css", "typescript"]


def test_no_recognized_job_requirements_returns_null_and_insufficient_information(
    extractor: SkillExtractor,
) -> None:
    """Unrecognized job descriptions return coverage_percentage=None and insufficient_information."""
    resume = "Experience with Python, Pytest, and Git."
    job = "Seeking a collaborative teammate with strong communication and ownership."

    result = match_resume_to_job(resume, job, extractor)

    assert result.status == "insufficient_information"
    assert result.coverage_percentage is None
    assert result.matched_skills == []
    assert result.missing_skills == []
    assert [s.id for s in result.additional_skills] == ["git", "pytest", "python"]
    assert result.summary.matched_job_skills_count == 0
    assert result.summary.total_job_skills_count == 0
    assert result.summary.total_resume_skills_count == 3


def test_matching_is_deterministic_across_repeated_runs(extractor: SkillExtractor) -> None:
    """Identical inputs must produce identical serialized outputs across runs."""
    resume = "Python, FastAPI, PostgreSQL, Git, Docker"
    job = "Python, FastAPI, Redis, Docker, CI/CD"

    first = match_resume_to_job(resume, job, extractor).model_dump()
    second = match_resume_to_job(resume, job, extractor).model_dump()

    assert first == second


def test_disclaimer_never_frames_coverage_as_hiring_probability(
    extractor: SkillExtractor,
) -> None:
    """Coverage disclaimer explicitly clarifies it is not a hiring probability."""
    result = match_resume_to_job("Python", "Python", extractor)
    lowered = result.disclaimer.lower()

    assert "not a hiring probability" in lowered
    assert "coverage" in lowered
