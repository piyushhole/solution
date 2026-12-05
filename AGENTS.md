# AGENTS.md — Engineering Rules for HireTrack AI

This file defines mandatory operating rules for all AI coding agents and contributors working in this repository.

---

## 1. Incremental Implementation
- Build strictly milestone by milestone as defined in [PRD.md](PRD.md) and tracked in [PROGRESS.md](PROGRESS.md).
- Do **not** implement features belonging to future milestones ahead of schedule (e.g., do not add Gemini calls before deterministic matching and core UI are verified).
- Keep changes minimal, modular, and scoped to the active milestone's acceptance criteria.
- Stop at the end of each milestone, verify all checks, update `PROGRESS.md`, and report before proceeding.

---

## 2. Testing & Verification
- Every behavioral change requires automated tests alongside implementation:
  - **Backend (Python/FastAPI):** `pytest` unit tests for matching, normalization, prioritization, and edge cases, plus API integration tests using an isolated temporary SQLite database.
  - **Frontend (React/TypeScript/Vite):** TypeScript typechecking (`tsc --noEmit`), production build (`npm run build`), and component/logic tests (`vitest`) once frontend scaffolding exists.
- Deterministic matching logic must have regression tests verifying identical outputs for identical inputs.
- Never claim a test, build, or check passes unless you ran it **after** your final edit and observed all reported assertions pass.

---

## 3. Secret Protection & Privacy
- **Never commit secrets:** API keys (including `GEMINI_API_KEY`), tokens, `.env` files, or private credentials must never be written to tracked files or logs.
- Use `.env.example` with placeholder values only; keep real `.env` files ignored via `.gitignore`.
- Never embed backend secrets in frontend code or `VITE_*` variables.
- Avoid placing real personal data (real resumes, emails, phone numbers) in test fixtures or sample seeds; use synthetic fixtures only.
- Inspect modified files and `git status` before finishing to ensure no secrets or database artifacts (`*.db`, `*.sqlite`) are staged or left untracked unintentionally.

---

## 4. Progress Tracking
- **Update `PROGRESS.md` after every milestone** (including M0).
- Each milestone entry in `PROGRESS.md` must record:
  - Status (`PENDING`, `IN_PROGRESS`, `DONE`, `BLOCKED`)
  - Date completed
  - Key deliverables
  - Verification commands executed and observed outcomes

---

## 5. Concise Reporting Format
Every milestone or task completion report **must** follow this exact structure and limits:

```text
STATUS: <concise overall status, e.g., M0 COMPLETE / M1 IN PROGRESS / BLOCKED>
BUILT:
- <point 1 (maximum 3 bullet points total)>
- <point 2>
- <point 3>
REVIEW:
- <file 1 (maximum 3 files listed)>
- <file 2>
- <file 3>
VERIFY:
- <command executed> -> <actual observed result>
ISSUES: <explicit blockers, gaps, or "None">
NEXT: <exactly one concrete next action>
```
