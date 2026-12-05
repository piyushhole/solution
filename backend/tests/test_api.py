"""API integration tests for GET /api/v1/health and POST /api/v1/match."""

import logging

from fastapi.testclient import TestClient
import pytest


def test_health_endpoint_returns_ok(client: TestClient) -> None:
    """GET /api/v1/health returns service status and taxonomy metadata."""
    response = client.get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "hiretrack-ai-backend"
    assert body["taxonomy_version"]
    assert body["taxonomy_skill_count"] >= 50


def test_match_endpoint_returns_coverage_and_skill_sets(client: TestClient) -> None:
    """POST /api/v1/match returns coverage percentage and matched/missing/additional lists."""
    response = client.post(
        "/api/v1/match",
        json={
            "resume_text": "Synthetic Candidate: built APIs with Python, FastAPI, and Git.",
            "job_description": "Junior Backend Role: Python, FastAPI, PostgreSQL, Docker.",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "matched"
    assert body["coverage_percentage"] == 50.0
    assert [item["id"] for item in body["matched_skills"]] == ["fastapi", "python"]
    assert [item["id"] for item in body["missing_skills"]] == ["docker", "postgresql"]
    assert [item["id"] for item in body["additional_skills"]] == ["git"]
    assert "not a hiring probability" in body["disclaimer"].lower()


def test_match_endpoint_returns_zero_for_known_requirements_without_match(
    client: TestClient,
) -> None:
    """POST /api/v1/match returns 0.0% when job skills exist but none match resume."""
    response = client.post(
        "/api/v1/match",
        json={
            "resume_text": "Synthetic Candidate: React, Vite, CSS.",
            "job_description": "Requires Java, Spring Boot, and PostgreSQL.",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "matched"
    assert body["coverage_percentage"] == 0.0
    assert body["matched_skills"] == []
    assert [item["id"] for item in body["missing_skills"]] == [
        "java",
        "postgresql",
        "spring_boot",
    ]


def test_match_endpoint_returns_null_and_insufficient_information(
    client: TestClient,
) -> None:
    """POST /api/v1/match returns null coverage and insufficient_information when no JD skills match."""
    response = client.post(
        "/api/v1/match",
        json={
            "resume_text": "Synthetic Candidate: Python and SQL.",
            "job_description": "Looking for motivated problem solver with great communication.",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "insufficient_information"
    assert body["coverage_percentage"] is None
    assert body["matched_skills"] == []
    assert body["missing_skills"] == []
    assert [item["id"] for item in body["additional_skills"]] == ["python", "sql"]


@pytest.mark.parametrize(
    "payload",
    [
        {"resume_text": "", "job_description": "Python"},
        {"resume_text": "   \n\t  ", "job_description": "Python"},
        {"resume_text": "Python", "job_description": "   "},
        {"resume_text": "Python"},
        {"resume_text": "Python", "job_description": "Python", "unexpected": "field"},
    ],
)
def test_match_endpoint_validates_inputs(client: TestClient, payload: dict[str, str]) -> None:
    """POST /api/v1/match rejects blank, missing, or unexpected fields with HTTP 422."""
    response = client.post("/api/v1/match", json=payload)

    assert response.status_code == 422


def test_match_endpoint_never_logs_raw_resume_or_job_description(
    client: TestClient,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Application logs must not include raw resume or job description text."""
    sentinel_resume = "SYNTHETIC_RESUME_SECRET_MARKER_98765 Python FastAPI"
    sentinel_jd = "SYNTHETIC_JD_SECRET_MARKER_54321 Python Docker"

    with caplog.at_level(logging.DEBUG):
        ok_resp = client.post(
            "/api/v1/match",
            json={"resume_text": sentinel_resume, "job_description": sentinel_jd},
        )
        assert ok_resp.status_code == 200

        bad_resp = client.post(
            "/api/v1/match",
            json={"resume_text": sentinel_resume, "job_description": "   "},
        )
        assert bad_resp.status_code == 422

    combined_logs = "\n".join(record.getMessage() for record in caplog.records)
    assert sentinel_resume not in combined_logs
    assert sentinel_jd not in combined_logs
    assert "SYNTHETIC_RESUME_SECRET_MARKER" not in combined_logs
    assert "SYNTHETIC_JD_SECRET_MARKER" not in combined_logs
