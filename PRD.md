# HireTrack AI — Product Requirements Document (PRD)

## 1. Overview
**HireTrack AI** is a local-first career intelligence and application tracking workspace designed to help early-career candidates evaluate job opportunities, diagnose concrete skill gaps, and prioritize high-impact career development actions.

The product starts with a transparent, deterministic skill-matching engine so candidates receive reproducible, explainable fit scores and gap rankings from day one. In a later milestone, Google Gemini will be introduced as an optional enrichment layer for unstructured resume/job-description parsing and tailored learning guidance.

---

## 2. User Problem & Target Audience

### Target Audience
- **Primary:** Early-career candidates (university students, recent graduates, bootcamp alumni, and career switchers with 0–2 years of industry experience) targeting software, data, product, or technical roles.
- **Secondary:** Career coaches and university placement mentors reviewing candidate readiness against target job descriptions.

### User Problem
Early-career candidates face three compounding friction points during job search:
1. **Opportunity Overload & Poor Signal:** Job titles ("Junior Engineer", "Associate Analyst", "New Grad SWE") mask wildly different technical expectations, leading candidates to apply blindly or overlook strong matches.
2. **Opaque Skill Gaps:** Rejections rarely include feedback. Candidates struggle to distinguish between *must-have* disqualifiers and *nice-to-have* preferences.
3. **Unprioritized Upskilling:** Without knowing which missing skills appear most frequently across their target roles, candidates waste months learning low-leverage tools instead of closing high-ROI gaps.

---

## 3. Existing Alternatives & Limitations

| Alternative | Strengths | Key Limitations for Early-Career Candidates |
| :--- | :--- | :--- |
| **Generic Job Boards (LinkedIn, Indeed)** | High volume of listings, easy apply | Black-box "match" badges; optimize for engagement/sponsored posts rather than skill-gap diagnosis or prioritized learning. |
| **Manual Spreadsheets (Notion, Excel)** | Flexible application tracking | Zero automated skill matching, high manual upkeep, no gap aggregation across saved roles. |
| **ATS Keyword Scanners (Jobscan, etc.)** | Fast keyword overlap percentage | Focus on resume wording tricks for a single posting; do not build a multi-role upskilling roadmap or track application lifecycle. |
| **Ad-Hoc LLM Chat (ChatGPT / Gemini Web)** | Conversational advice | Non-reproducible scores, prompt-dependent hallucinations, no persistent structured database of skills, opportunities, and progress over time. |

**HireTrack AI Differentiator:** Combines structured opportunity tracking, deterministic explainable matching, and cross-opportunity gap prioritization in a single workspace—adding LLM intelligence later only where unstructured text or coaching adds clear value.

---

## 4. Success Metrics

### Product & User Outcomes
- **Time-to-First-Match:** A candidate can create a profile, add a target opportunity, and inspect a scored skill-gap breakdown in **under 3 minutes**.
- **Gap Prioritization Clarity:** 100% of match scores expose exact matched, partial, and missing skills with explicit point weights (zero unexplainable black-box scores).
- **Roadmap Actionability:** Candidates can convert identified missing skills into prioritized development actions ranked by cross-role demand frequency and requirement criticality.

### Engineering & Quality Metrics
- **Deterministic Reproducibility:** Given identical candidate and opportunity inputs, the baseline matching engine produces **100% identical scores and rankings** across runs.
- **Test Coverage:** ≥ 85% line coverage on the backend matching and persistence layers before M2 completion.
- **API Latency:** Deterministic match computation and persistence complete in **< 100 ms** p95 locally.

---

## 5. Functional Requirements

### FR-1: Candidate Profile & Skill Inventory
- Candidates can create and edit a structured profile (target roles, experience level, summary) and maintain a list of skills with normalized names and proficiency levels (`beginner`, `intermediate`, `advanced`).

### FR-2: Opportunity Management
- Candidates can create, view, update, and archive target opportunities (company, role title, source URL, status, raw description) along with structured required and preferred skills.

### FR-3: Deterministic Skill Matching Engine (M1)
- Compute an overall fit score (0–100) comparing candidate skills against an opportunity's required and preferred skills.
- Support canonical skill normalization/aliasing (e.g., `py` / `python3` → `python`, `ts` → `typescript`).
- Weight required skills higher than preferred skills and account for proficiency level alignment.
- Output a deterministic, explainable breakdown: matched skills, under-leveled skills, missing required skills, and missing preferred skills.

### FR-4: Cross-Opportunity Skill Gap Prioritization
- Aggregate missing skills across all active/saved opportunities for a candidate.
- Rank recommended development priorities using deterministic scoring (e.g., frequency across target roles × required-vs-preferred weight).
- Allow candidates to track development actions (`todo`, `in_progress`, `completed`) and observe updated match scores when new skills are marked acquired.

### FR-5: Application Tracking Workflow
- Track each opportunity through defined pipeline stages (`saved`, `preparing`, `applied`, `interviewing`, `offer`, `rejected`, `archived`) with timestamps and personal notes.

### FR-6: Gemini-Powered Enrichment (M3 — Deferred)
- Optional extraction of structured skills and requirements from unstructured resume text and raw job descriptions via Google Gemini.
- Optional tailored project/study recommendations for top-ranked skill gaps.
- Must validate Gemini outputs against strict schemas and gracefully fall back to deterministic behavior if API keys are absent or calls fail.

---

## 6. Assumptions & Non-Goals

### Assumptions
- Single-user local-first deployment is sufficient for M0–M3; users run the app locally with SQLite persistence.
- Early-career candidates are willing to review/confirm extracted skills rather than relying blindly on fully autonomous scoring.
- Structured skill input precedes unstructured PDF/LLM parsing so core matching quality can be verified deterministically.

### Non-Goals (Out of Scope for Initial Releases)
- **Automated Job Scraping / Crawling:** No scraping of LinkedIn, Indeed, or third-party portals that violate Terms of Service.
- **Auto-Apply Bots:** HireTrack AI will not submit applications on a candidate's behalf.
- **Multi-Tenant SaaS Auth & Billing:** No user registration, OAuth, team RBAC, or payment processing in M0–M3.
- **Black-Box LLM-Only Scoring:** Gemini will never replace deterministic scoring as the sole source of truth for fit percentages.

---

## 7. Security & Privacy Requirements
1. **Local-First Data Ownership:** Candidate profiles, resumes, notes, and application history remain stored locally in SQLite; no telemetry or silent third-party uploads.
2. **Secret Protection:** API keys (including future `GEMINI_API_KEY`) must reside strictly in environment variables (`.env` excluded via `.gitignore`), never hardcoded in source files, frontend bundles, or version control.
3. **LLM Data Minimization (M3):** When Gemini integration is introduced, only the minimum text required for extraction/coaching is sent over HTTPS, never unredacted personal contact details unless explicitly provided in text, and Gemini calls must be strictly opt-in/server-side.
4. **Input & Query Safety:** All API payloads validated with strict Pydantic schemas; all SQLite operations use parameterized queries/ORM bindings to prevent SQL injection; strict CORS configuration restricted to the local Vite origin.
5. **Safe Logging:** Application logs must never emit API keys, raw resume PII, or sensitive environment variables.

---

## 8. Milestones & Acceptance Criteria

| Milestone | Scope | Acceptance Criteria |
| :--- | :--- | :--- |
| **M0: Planning & Architecture** | Author `PRD.md`, `ARCHITECTURE.md`, `AGENTS.md`, `PROGRESS.md`, `README.md`, and `.gitignore`. | All 6 root documents exist, cover required sections, contain no secrets, and `PROGRESS.md` records M0 completion. Stop before feature code. |
| **M1: Backend Core & Deterministic Matching** | FastAPI app skeleton, SQLite schema/migrations, CRUD endpoints for candidates/opportunities/applications, deterministic skill matcher, and gap aggregator. | `pytest` passes all unit/integration tests for normalization, scoring reproducibility, gap ranking, and CRUD APIs; healthcheck returns `200 OK`. |
| **M2: Frontend Workspace (React + Vite + TS)** | Typed API client, Candidate Profile & Skills editor, Opportunity board/detail view, Match Breakdown visualizer, and Gap Priority tracker. | TypeScript compiles with zero errors, Vite production build succeeds, frontend tests pass, and core user journey works end-to-end against local FastAPI + SQLite. |
| **M3: Gemini Enrichment Layer** | Server-side Gemini adapter for JD/resume skill extraction and study plan suggestions with strict schema validation and deterministic fallback. | Integration tests (mocked + optional live smoke test) pass; missing/invalid API key degrades cleanly without breaking deterministic matching; no key exposed to client. |
| **M4: Hardening & Release Readiness** | Security review, edge-case handling, end-to-end verification, and setup documentation polish. | Full test suite + lint + build pass cleanly; secret scan finds zero leaks; `README.md` setup instructions verified end-to-end. |
