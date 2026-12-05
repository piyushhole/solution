"""Deterministic, case-insensitive skill extraction with safe token boundaries."""

import re

from app.schemas.match import ExtractedSkill
from app.services.taxonomy import SkillTaxonomy, normalize_alias


def _alias_to_regex_fragment(alias: str) -> str:
    """Convert a normalized alias into an escaped regex supporting flexible internal whitespace."""
    parts = alias.split(" ")
    return r"\s+".join(re.escape(part) for part in parts)


class SkillExtractor:
    """Extract canonical skills from unstructured text using safe token boundaries."""

    def __init__(self, taxonomy: SkillTaxonomy) -> None:
        self._taxonomy = taxonomy
        # Sort longest-first so multi-word and suffixed tokens (e.g., C++, CI/CD, Node.js)
        # match before shorter prefixes (e.g., C, Node) at the same starting position.
        sorted_aliases = sorted(
            taxonomy.alias_to_skill_id.keys(),
            key=lambda alias: (-len(alias), alias),
        )
        alternation = "|".join(_alias_to_regex_fragment(alias) for alias in sorted_aliases)
        # Leading boundary prevents matching inside words, domains/filenames (.py, .js),
        # or compound tokens like Objective-C and R&D.
        # Trailing boundary prevents matching prefixes like Java in JavaScript, Go in Google,
        # C in C++/C#/C-level, or React in React.js while allowing trailing sentence punctuation.
        self._pattern = re.compile(
            rf"(?<![A-Za-z0-9_+#&.-])(?:{alternation})(?![A-Za-z0-9_+#&-])(?!\.[A-Za-z0-9_])",
            re.IGNORECASE,
        )

    @property
    def taxonomy(self) -> SkillTaxonomy:
        """Return the underlying skill taxonomy."""
        return self._taxonomy

    def extract(self, text: str) -> list[ExtractedSkill]:
        """Extract deduplicated canonical skills sorted deterministically by name and id."""
        if not text or not text.strip():
            return []

        observed_aliases: dict[str, list[str]] = {}
        seen_alias_keys: dict[str, set[str]] = {}

        for match in self._pattern.finditer(text):
            raw_token = " ".join(match.group(0).split())
            normalized_key = normalize_alias(raw_token)
            skill_id = self._taxonomy.alias_to_skill_id.get(normalized_key)
            if skill_id is None:
                continue

            if skill_id not in observed_aliases:
                observed_aliases[skill_id] = []
                seen_alias_keys[skill_id] = set()

            if normalized_key not in seen_alias_keys[skill_id]:
                seen_alias_keys[skill_id].add(normalized_key)
                observed_aliases[skill_id].append(raw_token)

        extracted: list[ExtractedSkill] = []
        for skill_id, aliases in observed_aliases.items():
            skill = self._taxonomy.skills_by_id[skill_id]
            extracted.append(
                ExtractedSkill(
                    id=skill.id,
                    name=skill.name,
                    category=skill.category,
                    matched_aliases=aliases,
                )
            )

        extracted.sort(key=lambda item: (item.name.lower(), item.id))
        return extracted
