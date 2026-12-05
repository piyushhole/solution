"""Loader and validator for the JSON skill taxonomy."""

from dataclasses import dataclass
from functools import lru_cache
import json
from pathlib import Path

from app.config import get_settings


@dataclass(frozen=True)
class TaxonomySkill:
    """Canonical skill definition loaded from the JSON taxonomy."""

    id: str
    name: str
    category: str
    aliases: tuple[str, ...]


@dataclass(frozen=True)
class SkillTaxonomy:
    """Validated in-memory skill taxonomy and normalized alias lookup."""

    version: str
    skills_by_id: dict[str, TaxonomySkill]
    alias_to_skill_id: dict[str, str]


def normalize_alias(alias: str) -> str:
    """Normalize whitespace and casing for canonical alias lookup."""
    return " ".join(alias.strip().lower().split())


def load_taxonomy(taxonomy_path: Path) -> SkillTaxonomy:
    """Load, validate, and index a JSON skill taxonomy file."""
    if not taxonomy_path.exists():
        raise FileNotFoundError(f"Skill taxonomy file not found: {taxonomy_path}")

    raw_data = json.loads(taxonomy_path.read_text(encoding="utf-8"))
    if not isinstance(raw_data, dict):
        raise ValueError("Skill taxonomy root must be a JSON object.")

    version = str(raw_data.get("version", "")).strip()
    if not version:
        raise ValueError("Skill taxonomy must define a non-empty 'version'.")

    raw_skills = raw_data.get("skills")
    if not isinstance(raw_skills, list) or not raw_skills:
        raise ValueError("Skill taxonomy must define a non-empty 'skills' list.")

    skills_by_id: dict[str, TaxonomySkill] = {}
    alias_to_skill_id: dict[str, str] = {}

    for entry in raw_skills:
        if not isinstance(entry, dict):
            raise ValueError("Each skill entry in taxonomy must be an object.")

        skill_id = str(entry.get("id", "")).strip().lower()
        name = str(entry.get("name", "")).strip()
        category = str(entry.get("category", "")).strip().lower()
        raw_aliases = entry.get("aliases")

        if not skill_id or not name or not category:
            raise ValueError("Each taxonomy skill requires non-empty 'id', 'name', and 'category'.")
        if skill_id in skills_by_id:
            raise ValueError(f"Duplicate taxonomy skill id: {skill_id}")
        if not isinstance(raw_aliases, list) or not raw_aliases:
            raise ValueError(f"Taxonomy skill '{skill_id}' must define a non-empty 'aliases' list.")

        normalized_aliases: list[str] = []
        seen_for_skill: set[str] = set()
        for raw_alias in raw_aliases:
            if not isinstance(raw_alias, str):
                raise ValueError(f"Non-string alias in skill '{skill_id}'.")
            alias = normalize_alias(raw_alias)
            if not alias:
                raise ValueError(f"Blank alias in skill '{skill_id}'.")
            if alias in seen_for_skill:
                continue
            existing_owner = alias_to_skill_id.get(alias)
            if existing_owner is not None and existing_owner != skill_id:
                raise ValueError(
                    f"Alias collision for '{alias}': mapped to both '{existing_owner}' and '{skill_id}'."
                )
            seen_for_skill.add(alias)
            normalized_aliases.append(alias)
            alias_to_skill_id[alias] = skill_id

        skills_by_id[skill_id] = TaxonomySkill(
            id=skill_id,
            name=name,
            category=category,
            aliases=tuple(normalized_aliases),
        )

    return SkillTaxonomy(
        version=version,
        skills_by_id=skills_by_id,
        alias_to_skill_id=alias_to_skill_id,
    )


@lru_cache(maxsize=1)
def get_default_taxonomy() -> SkillTaxonomy:
    """Load and cache the configured default skill taxonomy."""
    settings = get_settings()
    return load_taxonomy(settings.taxonomy_path)
