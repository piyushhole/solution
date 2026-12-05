"""Healthcheck endpoint."""

from fastapi import APIRouter, Depends

from app.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.taxonomy import SkillTaxonomy, get_default_taxonomy

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
def get_health(
    settings: Settings = Depends(get_settings),
    taxonomy: SkillTaxonomy = Depends(get_default_taxonomy),
) -> HealthResponse:
    """Return service status and loaded skill taxonomy metadata."""
    return HealthResponse(
        status="ok",
        service="hiretrack-ai-backend",
        version=settings.app_version,
        taxonomy_version=taxonomy.version,
        taxonomy_skill_count=len(taxonomy.skills_by_id),
    )
