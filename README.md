# fstack

MVP of an interactive project-planning tool: an interactive **Gantt chart** with a natural-language **chat** for bulk plan editing, Excel import/export, and task detail modals.

## Features (v0)

- **Gantt chart** with seeded test data on load; upload your own **Excel** task list
- **Chat panel** — edit the plan in natural language (move tasks, change dependencies, add tasks, reassign assignees); agent changes reflect on the chart instantly
- **Task modal** — click a task to see details (content TBD)
- **Excel export** — download the current plan as `.xlsx`

## Structure

```
fstack/
├── AGENTS.md       # project rules for AI agents
├── .omo/           # agent → model routing (OpenRouter)
├── .beads/         # tasks + ADR store (beads)
├── docs/adr/       # Architecture Decision Records
├── backend/        # FastAPI + pydantic v2 + uv — the whole backend
└── frontend/       # React + TanStack Start (Vite + Nitro)
```

## Run

```bash
# API (backend/)
uv run uvicorn app.main:app --reload --port 8000

# Web (frontend/)
npm install
npm run dev        # http://localhost:3000
```

## Status

Under construction — see `AGENTS.md` and `docs/adr/` for decisions, `.beads/` for the task list.
