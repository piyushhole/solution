"""Unit tests for JSON skill taxonomy loading and validation."""

import json
from pathlib import Path

import pytest

from app.services.taxonomy import SkillTaxonomy, load_taxonomy


def test_default_taxonomy_loads_cleanly(taxonomy: SkillTaxonomy) -> None:
    """Default skill taxonomy loads with valid version, skills, and alias index."""
    assert taxonomy.version
    assert len(taxonomy.skills_by_id) >= 50
    assert taxonomy.alias_to_skill_id["python"] == "python"
    assert taxonomy.alias_to_skill_id["py"] == "python"
    assert taxonomy.alias_to_skill_id["postgres"] == "postgresql"
    assert taxonomy.alias_to_skill_id["k8s"] == "kubernetes"


def test_load_taxonomy_rejects_alias_collision(tmp_path: Path) -> None:
    """Taxonomy loader raises ValueError if two skills claim the same alias."""
    bad_taxonomy = tmp_path / "collision.json"
    bad_taxonomy.write_text(
        json.dumps(
            {
                "version": "1.0.0",
                "skills": [
                    {"id": "skill_a", "name": "Skill A", "category": "cat", "aliases": ["shared"]},
                    {"id": "skill_b", "name": "Skill B", "category": "cat", "aliases": ["SHARED"]},
                ],
            }
        ),
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="Alias collision"):
        load_taxonomy(bad_taxonomy)


def test_load_taxonomy_rejects_duplicate_skill_id(tmp_path: Path) -> None:
    """Taxonomy loader raises ValueError if duplicate canonical skill IDs exist."""
    bad_taxonomy = tmp_path / "duplicate_id.json"
    bad_taxonomy.write_text(
        json.dumps(
            {
                "version": "1.0.0",
                "skills": [
                    {"id": "python", "name": "Python", "category": "lang", "aliases": ["python"]},
                    {"id": "python", "name": "Python 3", "category": "lang", "aliases": ["py3"]},
                ],
            }
        ),
        encoding="utf-8",
    )

    with pytest.raises(ValueError, match="Duplicate taxonomy skill id"):
        load_taxonomy(bad_taxonomy)


def test_load_taxonomy_rejects_missing_file(tmp_path: Path) -> None:
    """Taxonomy loader raises FileNotFoundError for missing file paths."""
    with pytest.raises(FileNotFoundError):
        load_taxonomy(tmp_path / "does_not_exist.json")
