# MVP Plan — fstack

Draft architecture for the v0. Backend specifics are pending a reference the user will provide; product-level structure below is reference-independent.

## 1. Goals (from the brief)

1. Open page → interactive **Gantt chart** with seeded (cached) test data. Optionally upload own **Excel** task list.
2. Next to the chart — a **chat** panel for natural-language bulk editing: move tasks, change dependencies, add tasks, reassign assignees. Agent-driven changes reflect on the chart **instantly**.
3. Click a task → **modal** with details (content TBD).
4. **Export** the plan back to Excel.

## 2. User flows

```
A. First load          → seeded plan (local cache / API) → Gantt renders
B. Upload Excel        → file → API parses → normalized plan → Gantt re-renders
C. Chat edit           → "перенеси задачу X на 3 дня" → agent tool-calls → plan diff → Gantt updates
D. Click task          → modal with details + inline quick edits
E. Export              → API generates .xlsx → browser download
```

## 3. Architecture overview

```
┌──────────────────────────┐        ┌──────────────────────────┐
│  frontend/               │  REST  │  backend/                │
│  TanStack Start          │ ◄────► │  FastAPI + pydantic v2   │
│  ───────────────         │        │  ───────────────         │
│  Gantt chart component   │        │  /api/plan (seeded)      │
│  Chat panel (useChat)    │        │  /api/plan/import        │
│  Task modal              │        │  /api/plan/export        │
│  TanStack Query (state)  │        │  /api/chat (agent)       │
└──────────────────────────┘        │  services/ (gantt ops,   │
                                    │   excel, chat editing)   │
                                    └──────────────────────────┘
```

- **Plan state**: single source of truth = API. Frontend holds a TanStack Query cache of the plan; seeded fallback data lives in frontend for offline demo (matches "renders without backend dependency").
- **Chat flow**: `POST /api/chat { message, plan }` → agent (OpenRouter, tool-calling, DeepSeek V4 Pro) decides edits → backend applies them **transactionally** → returns `{ plan, summary, changes[] }`. Frontend invalidates the query → Gantt re-renders. Streaming (SSE) optional later.
- **"Instant"**: changes apply after the agent's edit round-trip (seconds). True streaming of intermediate edits is a stretch goal.

## 4. Data model (draft)

```python
class Task(BaseModel):
    id: str                      # stable id, e.g. "T-12"
    name: str
    assignee: str | None
    start: date
    end: date                    # or duration_days; start+end is simpler for Gantt
    progress: int                # 0..100
    status: Literal["todo","in_progress","done","blocked"]
    dependencies: list[str]      # task ids
    priority: int                # 1..5, for coloring
    notes: str = ""              # modal content

class Plan(BaseModel):
    tasks: list[Task]
    meta: dict                   # name, dates bounds, source (seed|excel)
```

## 5. API surface (draft)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/plan` | current plan (seeded on boot) |
| POST | `/api/plan/import` | multipart `.xlsx` → normalized plan |
| GET | `/api/plan/export` | `.xlsx` download of current plan |
| POST | `/api/chat` | `{ message, plan }` → `{ plan, summary, changes[] }` |
| GET | `/health` | liveness |

## 6. Frontend structure

```
src/
├── routes/
│   └── index.tsx          # main page: Gantt + chat + modals
├── components/
│   ├── gantt/             # chart wrapper (lib TBD)
│   ├── chat/              # ChatPanel, MessageList, InputBar
│   ├── task-modal/        # TaskModal, inline editors
│   └── upload/            # ExcelUploadButton, ExportButton
├── lib/
│   ├── api.ts             # typed API client (TanStack Query hooks)
│   ├── seed.ts            # fallback seed data
│   └── plan.ts            # plan helpers (diff, normalize)
```

## 7. Chat agent design

- **Model**: `openrouter/deepseek/deepseek-v4-pro-0813` (thinking agent) — configured per project `.omo/omo.jsonc`; the chat endpoint uses the same OpenRouter key from backend env.
- **Mechanism**: structured tool calls, not free-form prose:
  - `move_task(task_id, new_start, new_end?)`
  - `add_task(name, start?, end?, assignee?, dependencies?)`
  - `remove_task(task_id)`
  - `set_dependency(task_id, depends_on, add|remove)`
  - `reassign(task_id, assignee)`
  - `set_progress(task_id, progress)`
- **Backend**: applies tools in order, validates (no circular deps, dates sane), returns diff. Rejects invalid batches with a clear message the agent can correct.
- Frontend sends `plan` JSON with each message → stateless agent turn; keeps history in the chat UI (messages array), not in the API.

## 8. Excel import/export format

Suggested column mapping (both directions):

| Column | Task field | Notes |
|---|---|---|
| ID | id | optional on import; generated if absent |
| Task Name | name | required |
| Assignee | assignee | |
| Start Date | start | ISO or `YYYY-MM-DD` |
| End Date | end | |
| Progress % | progress | 0–100 |
| Status | status | todo/in_progress/done/blocked |
| Dependencies | dependencies | comma/`;`-separated IDs |
| Priority | priority | 1–5 |

## 9. Open questions (need your input)

1. **Gantt library**: `gantt-task-react` (React-native, deps/click support, stale-ish) · `frappe-gantt` (polished, vanilla, wrapper needed) · custom SVG (full control, more work). My pick: **gantt-task-react** for speed, swap later if it fights us.
2. **Chat streaming**: single response (fast to build) vs SSE streaming (nicer UX). MVP: single response.
3. **Modal content**: fields beyond the table (notes, priority, dependencies editor)? Proposal: name/assignee/dates/progress/status/dependencies + notes — all inline-editable.
4. **Plan persistence**: in-memory on the API (resets on restart) is fine for MVP? Or localStorage persistence on the frontend?
5. **Excel import**: replace whole plan, or merge with existing tasks?
6. **Backend reference**: structure/stack of `backend/` per your reference — pending.

## 10. Milestones

1. Backend skeleton (per reference) + `/api/plan` seeded → Gantt renders seeded data.
2. Excel import → plan replaces/merges → Gantt re-renders.
3. Chat endpoint with tool-calling agent → edits apply → Gantt updates.
4. Task modal + inline edits.
5. Excel export.
