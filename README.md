# HireTrack AI

**HireTrack AI** helps early-career candidates identify suitable job opportunities, diagnose concrete skill gaps, and prioritize career development actions with transparent, explainable matching.

## Current Status
- **Milestone M0 (Planning & Architecture):** Complete.
- **Implementation:** Not started yet (stopping at M0 per project plan; deterministic matching begins in M1, Gemini integration follows in M3).

## Technology Stack
- **Backend:** Python, FastAPI, SQLite
- **Frontend:** React, TypeScript, Vite
- **AI Enrichment (Phase 2 / M3):** Google Gemini API (server-side, schema-validated, with deterministic fallback)

## Project Documentation
- [PRD.md](PRD.md) — Problem statement, target audience, alternatives, metrics, functional requirements, non-goals, and milestones.
- [ARCHITECTURE.md](ARCHITECTURE.md) — System design, stack justification, SQLite schema, deterministic matching math, and security controls.
- [AGENTS.md](AGENTS.md) — Engineering rules for incremental delivery, testing, secret protection, and reporting.
- [PROGRESS.md](PROGRESS.md) — Milestone tracker and completion log.

## Planned Execution Roadmap
1. **M0:** Documentation, architecture, and repository hygiene *(Complete)*
2. **M1:** FastAPI backend, SQLite persistence, and deterministic skill matching & gap prioritization
3. **M2:** React + TypeScript + Vite frontend connected to local backend
4. **M3:** Gemini integration for unstructured resume/JD extraction and tailored learning suggestions
5. **M4:** Hardening, security audit, and release verification
