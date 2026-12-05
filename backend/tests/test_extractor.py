"""Unit tests for deterministic skill extraction and token boundary safety."""

from app.services.extractor import SkillExtractor


def test_case_insensitive_alias_extraction(extractor: SkillExtractor) -> None:
    """Skills are extracted case-insensitively and mapped to canonical IDs."""
    text = "Proficient in PYTHON3, ts, ReactJS, Postgres, and K8S."
    extracted = extractor.extract(text)
    ids = {skill.id for skill in extracted}

    assert ids == {"kubernetes", "postgresql", "python", "react", "typescript"}


def test_safe_token_boundaries_prevent_false_positives(extractor: SkillExtractor) -> None:
    """Substrings inside unrelated words, filenames, or domains must not match."""
    text = (
        "We are going to build reactive, digital solutions for Google and MongoDB. "
        "Check main.py, index.js, styles.css, and docs at example.net or aws.amazon.com. "
        "Also avoid NoSQL and go-to-market buzzwords, R&D, C-level, and Objective-C."
    )
    extracted = extractor.extract(text)
    ids = {skill.id for skill in extracted}

    assert ids == {"mongodb"}
    assert "go" not in ids
    assert "react" not in ids
    assert "git" not in ids
    assert "python" not in ids
    assert "javascript" not in ids
    assert "css" not in ids
    assert "dotnet" not in ids
    assert "aws" not in ids
    assert "sql" not in ids
    assert "r" not in ids
    assert "c" not in ids


def test_special_character_skills_and_punctuation(extractor: SkillExtractor) -> None:
    """Special-character tokens like C++, C#, .NET, Node.js, and CI/CD extract safely."""
    text = "Required: C++, C#, .NET, Node.js. Experience with CI/CD, HTML/CSS/JS, and C/C++."
    extracted = extractor.extract(text)
    ids = {skill.id for skill in extracted}

    assert ids == {"c", "ci_cd", "cpp", "csharp", "css", "dotnet", "html", "javascript", "nodejs"}


def test_java_does_not_match_javascript_and_sql_does_not_match_postgresql(
    extractor: SkillExtractor,
) -> None:
    """Prefix/suffix skill tokens do not leak across distinct canonical skills."""
    extracted = extractor.extract("Built apps with JavaScript, TypeScript, and PostgreSQL.")
    ids = {skill.id for skill in extracted}

    assert ids == {"javascript", "postgresql", "typescript"}
    assert "java" not in ids
    assert "sql" not in ids


def test_multiline_whitespace_and_deduplication(extractor: SkillExtractor) -> None:
    """Multi-word aliases match across line breaks and deduplicate aliases deterministically."""
    text = "Experience in machine\nlearning, Machine Learning, python, PY, and Python3."
    extracted = extractor.extract(text)
    by_id = {skill.id: skill for skill in extracted}

    assert set(by_id.keys()) == {"machine_learning", "python"}
    assert by_id["python"].matched_aliases == ["python", "PY", "Python3"]
    assert by_id["machine_learning"].matched_aliases == ["machine learning"]


def test_extraction_order_is_deterministic(extractor: SkillExtractor) -> None:
    """Extracted skills are always sorted deterministically regardless of input order."""
    first = extractor.extract("Docker, SQL, FastAPI, Python")
    second = extractor.extract("Python, FastAPI, SQL, Docker")

    assert [s.id for s in first] == [s.id for s in second]
    assert [s.id for s in first] == ["docker", "fastapi", "python", "sql"]
