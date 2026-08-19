# ADR-0001: Monorepo structure — two apps, no shared JS workspace

- **Status**: Accepted
- **Date**: 2026-08-19

## Context

fstack is an MVP of an interactive project-planning tool: a Gantt chart + natural-language chat editing + Excel import/export. It needs a web frontend and an API backend. We need a repository layout that is simple for an MVP but doesn't paint us into a corner if shared code appears later.

The project uses oh-my-openagent (OpenCode) for development, with project-level model routing in `.omo/omo.jsonc` and a task/ADR store in `.beads/`.

## Decision

Two top-level app directories, no shared workspace yet:

```
fstack/
├── backend/     # FastAPI + pydantic v2 + uv — the whole backend
└── frontend/    # React + TanStack Start (Vite + Nitro + file-based routes)
```

- `backend/` holds the entire API server: FastAPI app, pydantic schemas, routers, services (chat editing, excel, gantt ops).
- `frontend/` holds the web app: TanStack Start scaffold with file-based routing, `src/routes/`, `src/components/`.
- No `packages/` shared workspace yet. Both apps are standalone (own `pyproject.toml` / `package.json`).

## Consequences

- **Simple**: no workspace orchestration to learn or maintain for an MVP.
- **Shared types duplication**: the plan/task schema exists on both sides (pydantic + TypeScript). For an MVP we accept duplication; the boundary contract is the JSON shape of `Task`/`Plan` served by the API.
- **Trigger to add `packages/`**: when real duplication appears beyond the schema (e.g. shared plan-mutation logic, shared validation), extract a shared package then.
- **Model routing** lives in `.omo/omo.jsonc` at the repo root — works for both app directories since OpenCode is launched from the repo root.
- **Tasks/ADR** live in `.beads/` (user-managed), ADRs in `docs/adr/`.

## Alternatives considered

- **`apps/web` + `apps/api` under a workspace root** — more ceremony than the MVP needs; no shared code yet.
- **Single app (frontend only)** — rejected: chat editing and Excel parsing are backend concerns; the API boundary is the natural place for the agent's tool-calling edits.
