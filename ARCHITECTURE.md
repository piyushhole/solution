# HireTrack AI — Architecture & Technical Design

## 1. System Overview
HireTrack AI uses a clean three-tier local-first architecture:

```
┌──────────────────────────────────────────────────────────┐
│                Frontend (React + TS + Vite)              │
│  Profile & Skills │ Opportunities │ Gap Roadmap │ Board  │
└────────────────────────────┬─────────────────────────────┘
                             │ HTTP / JSON (REST API)
┌────────────────────────────▼─────────────────────────────┐
│                  Backend (Python + FastAPI)              │
│  API Routers ──► Domain Services                         │
│                    ├── Deterministic Matcher (M1)        │
│                    ├── Gap Priority Engine (M1)          │
│                    └── Gemini Enrichment Adapter (M3)    │
└────────────────────────────┬─────────────────────────────┘
                             │ Parameterized SQL
┌────────────────────────────▼─────────────────────────────┐
│                     SQLite Database                      │
│  candidates │ skills │ opportunities │ matches │ actions │
└──────────────────────────────────────────────────────────┘
```

### Core Architectural Principle
**Deterministic Core, Probabilistic Edge:** All fit scoring, skill normalization, and cross-role gap prioritization run deterministically in Python first (M1). Google Gemini (M3) is isolated behind a server-side service interface to handle unstructured text extraction and natural-language coaching without compromising score reproducibility or security.

---

## 2. Technology Stack & Justification

| Layer | Choice | Justification |
| :--- | :--- | :--- |
| **Backend Language** | **Python 3.11+** | Rich ecosystem for text processing, data validation, testing (`pytest`), and official Google Gemini SDK support in M3. |
| **API Framework** | **FastAPI** | Automatic OpenAPI schema generation, strict request/response validation via Pydantic v2, async-ready for external Gemini calls, and high developer velocity. |
| **Database** | **SQLite** | Zero-configuration embedded relational store ideal for local-first single-user workflows; strong ACID guarantees and straightforward migration path to PostgreSQL if multi-user hosting is ever needed. |
| **Frontend Framework** | **React + TypeScript** | Strong static typing mirrors FastAPI/Pydantic contracts, preventing schema drift across forms, skill breakdowns, and pipeline states. |
| **Build Tooling** | **Vite** | Instant HMR during development, fast TypeScript bundling, and clean environment variable isolation (`VITE_*` never holds backend secrets). |
| **LLM (Phase 2 / M3)** | **Google Gemini API** | High-quality structured output (JSON mode / schema constraints) for parsing raw job descriptions and generating actionable early-career learning guidance. |

---

## 3. Planned Repository Layout
*(To be created incrementally starting in M1 and M2 — not yet scaffolded in M0.)*

```text
.
├── PRD.md
├── ARCHITECTURE.md
├── AGENTS.md
├── PROGRESS.md
├── README.md
├── .gitignore
├── .env.example
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app factory, CORS, healthcheck
│   │   ├── config.py            # Settings loaded from env (no secrets in code)
│   │   ├── db/
│   │   │   ├── database.py      # SQLite connection & session management
│   │   │   └── models.py        # Relational schema definitions
│   │   ├── schemas/             # Pydantic v2 request/response contracts
│   │   ├── services/
│   │   │   ├── normalizer.py    # Canonical skill alias resolution
│   │   │   ├── matcher.py       # Deterministic scoring & gap breakdown
│   │   │   ├── prioritizer.py   # Cross-opportunity skill gap ranking
│   │   │   └── llm_gemini.py    # (M3) Optional Gemini adapter + fallback
│   │   └── routers/             # FastAPI route modules
│   ├── tests/                   # pytest unit & API integration tests
│   └── requirements.txt / pyproject.toml
└── frontend/
    ├── src/
    │   ├── api/                 # Typed REST client
    │   ├── types/               # Shared TS interfaces matching API schemas
    │   ├── components/          # Reusable UI components
    │   └── pages/               # Profile, Opportunities, Gap Roadmap views
    ├── tests/                   # Vitest component & logic tests
    ├── package.json
    └── vite.config.ts
```

---

## 4. Data Model (SQLite)

All tables use explicit primary keys, foreign keys (`PRAGMA foreign_keys = ON`), and ISO-8601 UTC timestamps.

1. **`candidates`**
   - `id` (INTEGER PK)
   - `name` (TEXT NOT NULL)
   - `target_role` (TEXT)
   - `experience_years` (REAL DEFAULT 0)
   - `summary` (TEXT)
   - `created_at`, `updated_at` (TEXT)

2. **`candidate_skills`**
   - `id` (INTEGER PK)
   - `candidate_id` (INTEGER FK → `candidates.id` ON DELETE CASCADE)
   - `raw_name` (TEXT NOT NULL)
   - `canonical_name` (TEXT NOT NULL)
   - `proficiency` (TEXT CHECK IN `'beginner' | 'intermediate' | 'advanced'`)
   - UNIQUE(`candidate_id`, `canonical_name`)

3. **`opportunities`**
   - `id` (INTEGER PK)
   - `title` (TEXT NOT NULL)
   - `company` (TEXT NOT NULL)
   - `source_url` (TEXT)
   - `raw_description` (TEXT)
   - `status` (TEXT CHECK IN `'saved' | 'preparing' | 'applied' | 'interviewing' | 'offer' | 'rejected' | 'archived'`)
   - `notes` (TEXT)
   - `created_at`, `updated_at` (TEXT)

4. **`opportunity_skills`**
   - `id` (INTEGER PK)
   - `opportunity_id` (INTEGER FK → `opportunities.id` ON DELETE CASCADE)
   - `raw_name` (TEXT NOT NULL)
   - `canonical_name` (TEXT NOT NULL)
   - `importance` (TEXT CHECK IN `'required' | 'preferred'`)
   - `min_proficiency` (TEXT CHECK IN `'beginner' | 'intermediate' | 'advanced'`)
   - UNIQUE(`opportunity_id`, `canonical_name`)

5. **`match_snapshots`** *(optional cached/persisted evaluation results)*
   - `id` (INTEGER PK)
   - `candidate_id` (INTEGER FK)
   - `opportunity_id` (INTEGER FK)
   - `score` (REAL NOT NULL)
   - `breakdown_json` (TEXT NOT NULL)
   - `engine_version` (TEXT NOT NULL)
   - `computed_at` (TEXT NOT NULL)

6. **`development_actions`**
   - `id` (INTEGER PK)
   - `candidate_id` (INTEGER FK)
   - `canonical_skill` (TEXT NOT NULL)
   - `priority_score` (REAL NOT NULL)
   - `status` (TEXT CHECK IN `'todo' | 'in_progress' | 'completed'`)
   - `notes` (TEXT)
   - `updated_at` (TEXT)

---

## 5. Deterministic Skill Matching Design (M1)

### 5.1 Normalization
- Lowercase, trim whitespace, strip punctuation noise where safe, and map known aliases via a versioned dictionary (e.g., `reactjs` / `react.js` → `react`, `py` / `python3` → `python`, `postgres` / `postgresql` → `postgresql`).
- Both candidate and opportunity skills store `raw_name` (for display) and `canonical_name` (for deterministic matching).

### 5.2 Scoring Formula
- **Importance Weights:** `required = 2.0`, `preferred = 1.0`.
- **Proficiency Alignment Factor:** Map `beginner = 1`, `intermediate = 2`, `advanced = 3`.
  - Candidate meets or exceeds `min_proficiency` → `1.0` credit.
  - Candidate is 1 level below → `0.6` partial credit.
  - Candidate is 2 levels below → `0.3` partial credit.
  - Skill missing → `0.0` credit.
- **Fit Score:**
  $$\text{Score} = \text{round}\left(100 \times \frac{\sum w_i \cdot c_i}{\sum w_i}, 1\right)$$
  *(If an opportunity has zero structured skills, return `0.0` with an explicit warning flag rather than raising an error.)*

### 5.3 Cross-Opportunity Gap Prioritization
For every missing or under-leveled canonical skill across active (`saved`, `preparing`, `applied`) opportunities:
- Compute `priority_score = sum(importance_weight * deficit)` where `deficit = 1.0 - credit`.
- Sort descending by `priority_score`, then by `required_count`, then alphabetically by `canonical_skill` for deterministic tie-breaking.

---

## 6. Gemini Integration Architecture (M3 — Deferred)
When M3 begins, Gemini will be integrated exclusively on the FastAPI backend:
- **Interface Boundary:** `EnrichmentService` defines abstract operations (`extract_skills(text)`, `suggest_roadmap(gaps, target_role)`).
- **Strict Validation:** Gemini responses must request structured JSON and pass Pydantic validation before entering SQLite or UI responses.
- **Zero-Regression Fallback:** If `GEMINI_API_KEY` is unset, rate-limited, or returns invalid JSON, the backend returns deterministic keyword/alias extraction results and a clear status indicator (`enrichment_mode: "deterministic_fallback"`).

---

## 7. Security & Privacy Controls
- **No Frontend Secrets:** `GEMINI_API_KEY` and DB paths are server-side only; Vite never bundles sensitive credentials.
- **CORS Policy:** FastAPI allows only explicit local origins (e.g., `http://localhost:5173`).
- **SQL Injection Prevention:** Parameterized queries exclusively; no string interpolation in SQL statements.
- **Error Hygiene:** API errors return structured JSON messages without raw stack traces or environment dumps in responses.
- **Data Minimization:** Future Gemini prompts receive job descriptions and skill lists—never database identifiers or sensitive PII headers unless explicitly submitted by the user for parsing.
