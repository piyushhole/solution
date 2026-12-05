# HireTrack AI — Project Progress

## Milestone Overview

| Milestone | Description | Status | Completed Date |
| :--- | :--- | :--- | :--- |
| **M0** | Project Definition, Architecture, Agent Rules & Repo Hygiene | **DONE** | 2026-11-28 |
| **M1** | Backend Core (FastAPI Deterministic Skill Matching API & Taxonomy) | **DONE** | 2026-11-28 |
| **M2** | Frontend Workspace (React, TypeScript, Vite & End-to-End Integration) | PENDING | — |
| **M3** | Gemini Enrichment Integration (Skill Extraction & Roadmap Coaching) | PENDING | — |
| **M4** | Security Audit, Hardening & Release Readiness | PENDING | — |

---

## Milestone Log

### M0 — Planning, Architecture & Governance
- **Status:** DONE (`2026-11-28`)
- **Deliverables:**
  - Created [PRD.md](PRD.md) covering user problem, target audience, alternatives, success metrics, functional requirements, assumptions/non-goals, security/privacy, and milestones M0–M4.
  - Created [ARCHITECTURE.md](ARCHITECTURE.md) specifying the Python/FastAPI/SQLite/React/TS/Vite stack, data schema, deterministic scoring formula, and deferred Gemini boundary.
  - Created [AGENTS.md](AGENTS.md) enforcing incremental milestones, automated testing, secret protection, `PROGRESS.md` updates, and concise reporting.
  - Created [README.md](README.md) and [.gitignore](.gitignore).
- **Verification:** Verified all 6 files exist on disk, `git status` shows no secrets or build/DB artifacts, and no application features were implemented ahead of M1.
- **Next:** Begin M1 (Backend Core & Deterministic Skill Matching) when approved.

### M1 — Deterministic Skill Matching Backend
- **Status:** DONE (`2026-11-28`)
- **Deliverables:**
  - Created modular FastAPI backend in `backend/app/` (`main.py`, `config.py`, `schemas/`, `services/`, `routers/`) with `.env.example`, `backend/requirements.txt`, and `backend/pyproject.toml`.
  - Added validated JSON skill taxonomy (`backend/app/data/skill_taxonomy.json`) with canonical IDs, categories, and aliases.
  - Implemented `GET /api/v1/health` and `POST /api/v1/match` with typed Pydantic schemas, case-insensitive extraction with safe token boundaries, matched/missing/additional skill partitioning, coverage percentage (`0.0` for zero overlap, `null` + `insufficient_information` when no job requirements are recognized), non-probability disclaimer, strict input validation, and no raw resume/JD logging.
  - Added 25 unit and API integration tests in `backend/tests/`.
- **Verification:** `.venv/bin/pytest backend/tests -c backend/pyproject.toml` -> `25 passed, 1 warning in 0.05s`.
- **Next:** Proceed to M2 (Frontend Workspace or SQLite persistence as prioritized next).
