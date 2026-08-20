# AGENTS.md — fstack

Project-level rules for AI agents working in this repository. Read this first.

## Project Overview

**fstack** — MVP of an interactive project-planning tool:

1. User opens the page and immediately sees an interactive **Gantt chart** with seeded (cached) test data. They can also upload their own **Excel** file with a task list.
2. Next to the chart — a **chat** panel. Through it the user can bulk-edit the plan in natural language: move tasks, change dependencies, add new tasks, reassign assignees. Agent-driven changes reflect on the chart **instantly**.
3. Clicking a task opens a **modal** with details (content TBD by us).
4. The plan can be **exported back to Excel**.

## Repository Layout (monorepo)

```
fstack/
├── AGENTS.md              # this file
├── .omo/omo.jsonc         # project-level agent → model routing (OpenRouter)
├── .beads/                # tasks + ADR store (user-managed, beads tool)
├── docs/
│   └── adr/               # Architecture Decision Records
├── backend/               # FastAPI + pydantic v2 + uv — the whole backend
│   ├── pyproject.toml
│   └── app/
│       ├── main.py
│       ├── schemas.py     # pydantic models (Task, Plan, ...)
│       ├── routers/       # API endpoints
│       └── services/      # business logic (chat editing, excel, gantt ops)
└── frontend/              # React + TanStack Start (Vite + Nitro + file-based routes)
    ├── package.json       # npm-based scaffold (package-lock.json)
    ├── AGENTS.md          # frontend rules + TanStack Intent skill index (see below)
    └── src/
        ├── routes/        # file-based routing (routeTree.gen.ts is AUTO-GENERATED — never hand-edit)
        ├── components/
        └── ...
```

## Model Routing (OpenRouter) — IMPORTANT

All agents spawned in this repo route through **OpenRouter** via project-level `.omo/omo.jsonc` (overrides global `~/.omo/omo.jsonc`):

| Role | Model |
| --- | --- |
| Thinking / heavy agents (sisyphus, oracle, prometheus, metis, momus, atlas, junior; categories: visual-engineering, ultrabrain, deep, artistry, unspecified-high) | `openrouter/deepseek/deepseek-v4-pro-0813` |
| Fast agents (librarian, explore; categories: quick, unspecified-low, writing) | `openrouter/~deepseek/deepseek-v4-flash-latest` |
| Multimodal (multimodal-looker) | `openrouter/moonshotai/kimi-k2.7-code` |

- OpenRouter API key lives in `~/.local/share/opencode/auth.json` under `openrouter` (type `api`).
- If a model 404s, verify the ID with `opencode models | grep openrouter` — never invent model IDs.

## Commands

```bash
# API (backend)
uv run uvicorn app.main:app --reload --port 8000   # dev server
uv run alembic upgrade head                        # apply migrations (required before first start)
uv run alembic revision --autogenerate -m "..."    # new migration after model changes
uv add <package>                                    # add dependency
uv run pytest                                       # tests
uv run ruff check app tests alembic                # lint
uv run mypy app tests                              # type check
uv run pre-commit run --all-files                  # run hooks manually

# Web (frontend)
npm install
npm run dev                                         # Vite dev server (port 3000)
npm run generate-routes                             # regenerate routeTree.gen.ts (tsr generate)
npm run check                                       # biome check

# Tasks / ADR (beads — user-managed, see .beads/ for actual commands)
```

## Git Workflow (MUST)

**Everything goes through git.** The repo has pre-commit hooks — they run automatically on every commit:

- **After every commit, run `pre-commit run --all-files`** and fix whatever it flags before proceeding.
- Before committing: `git status` + `git diff` to review what's staged; stage only intended files.
- Never commit secrets (`.env`, keys) — `detect-private-key` hooks guard this.
- `pre-commit` re-runs on staged files at commit time; if a hook modifies files (e.g. ruff-format), re-add and re-commit those changes.
- Only commit when explicitly asked by the user. Use concise conventional commit messages.
- Schema changes: **never `Base.metadata.create_all`** — only Alembic migrations (`alembic revision --autogenerate` + `alembic upgrade head`), committed with the code.

## Architecture Decisions

- **Monorepo, two apps, no shared JS workspace yet**: `frontend` (frontend) + `backend` (backend). Add `packages/` only when real duplication appears (e.g. shared plan schema types).
- **Stack**: React + TanStack Start (Vite + Nitro + file-based TanStack Router) · FastAPI + pydantic v2 + uv + SQLAlchemy (async, SQLite now → psycopg3/Postgres later) · Dishka DI · dynaconf config · Alembic migrations · **FastMCP server embedded in the backend** (plan-edit tools, `/mcp/`) · **pydantic-ai** chat agent over `MCPToolset(in-process FastMCP)` · **pydantic-ai AGUIAdapter** for `POST /api/chat` (AG-UI SSE, TanStack AI wire) · jinja2 system prompt (`configs/prompts/chat_agent.j2`, path in config).
- **Chat agent edits the plan via MCP tool calls** (move_task, add_task, set_dependency, reassign...), not free-form prose. **Verified live**: each tool-call resolves in its own Dishka REQUEST scope via `@inject` → fresh `AsyncSession` → interactor validates and **commits inside** → scope closes. No nested transactions, no locks during LLM latency. Errors surface to the LLM as tool errors (`tool_error_behavior='retry'` self-correction). AGUI SSE events stream per tool-call → frontend re-renders live. No `@tanstack/ai-openai`; the LLM call stays in Python.
- **Chat history**: backend stateless (AG-UI client-held history); frontend keeps multi-chats in localStorage with tabs (see ADR-0003).
- Full rationale in `docs/adr/` (0001 monorepo · 0002 backend layers · 0003 frontend · 0004 MCP/streaming/Excel/delivery).

## Coding Conventions

- **API**: typed pydantic v2 models (parse-don't-validate), no `Any` leaks at boundaries, keep files < ~250 LOC (split into modules), consumer-routed logging, Dishka DI (`FromDishka` in routes, no FastAPI `Depends`), business logic in `@dataclass(slots=True)` **Interactors** (in `application/interactors/`).
- **Web**: TypeScript strict, no `as any` / `@ts-ignore` / `@ts-expect-error`, no empty `catch {}`, TanStack Router file-based routes.
- **General**: match existing patterns, fix minimally when bugfixing (no refactors while fixing), tests before locking behavior where it matters.
- Commit only when explicitly asked. Write concise conventional commit messages.

## MVP Scope (v0)

- Seeded Gantt data served by API (`GET /api/plan`) — frontend renders without backend dependency for demo (cache).
- Excel import: frontend uploads file → API parses (openpyxl) → normalized plan (replace). Columns per brief: задача, описание, исполнитель, длительность, предшественники; backend forward-schedules start/end.
- Excel export: API generates `.xlsx` → browser download.
- Chat: AG-UI SSE via pydantic-ai + FastMCP tools — live plan edits, multi-chat tabs (localStorage).
- Task modal: details + inline quick edits.
- Local stack: `podman compose up --build` (backend :8000 + frontend :3000, `docker-compose.yml`).

## Environment

- bun 1.3.14 · node 22 · python 3.12 · uv 0.11.15 (at `~/.local/bin/uv`)
- OpenCode 1.18.18 + oh-my-openagent plugin (see `~/.omo/omo.jsonc` for global config)

## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Agent Context Profiles

The managed Beads block is task-tracking guidance, not permission to override repository, user, or orchestrator instructions.

- **Conservative (default)**: Use `bd` for task tracking. Do not run git commits, git pushes, or Dolt remote sync unless explicitly asked. At handoff, report changed files, validation, and suggested next commands.
- **Minimal**: Keep tool instruction files as pointers to `bd prime`; use the same conservative git policy unless active instructions say otherwise.
- **Team-maintainer**: Only when the repository explicitly opts in, agents may close beads, run quality gates, commit, and push as part of session close. A current "do not commit" or "do not push" instruction still wins.

## Session Completion

This protocol applies when ending a Beads implementation workflow. It is subordinate to explicit user, repository, and orchestrator instructions.

1. **File issues for remaining work** - Create beads for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **Handle git/sync by active profile**:
   ```bash
   # Conservative/minimal/default: report status and proposed commands; wait for approval.
   git status

   # Team-maintainer opt-in only, unless current instructions forbid it:
   git pull --rebase
   git push
   git status
   ```
5. **Hand off** - Summarize changes, validation, issue status, and any blocked sync/commit/push step

**Critical rules:**
- Explicit user or orchestrator instructions override this Beads block.
- Do not commit or push without clear authority from the active profile or the current user request.
- If a required sync or push is blocked, stop and report the exact command and error.
