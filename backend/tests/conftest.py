"""Shared pytest fixtures using synthetic non-PII test data."""

from fastapi.testclient import TestClient
import pytest

from app.main import create_app
from app.services.extractor import SkillExtractor
from app.services.taxonomy import SkillTaxonomy, get_default_taxonomy


@pytest.fixture(scope="session")
def taxonomy() -> SkillTaxonomy:
    """Return the validated default JSON skill taxonomy."""
    return get_default_taxonomy()


@pytest.fixture(scope="session")
def extractor(taxonomy: SkillTaxonomy) -> SkillExtractor:
    """Return a deterministic SkillExtractor backed by the default taxonomy."""
    return SkillExtractor(taxonomy)


@pytest.fixture()
def client() -> TestClient:
    """Return a FastAPI TestClient for API integration tests."""
    app = create_app()
    return TestClient(app)
