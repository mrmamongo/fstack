# ADR-0002: Backend architecture — layered, Dishka DI, SQLite→Postgres

- **Status**: Accepted
- **Date**: 2026-08-19

## Context

The backend follows the approach of a production reference (`~/work/ergpt/backend`): hexagonal layering, Dishka DI, thin FastAPI routers, gateway-separated infra, structlog, dynaconf config. The reference is a 1100+ file monolith (NATS, Qdrant, S3, TaskIQ, auth). fstack is an MVP — we keep the *discipline* but cut the ceremony, and improve incrementally later.

## Decision

### Layers

```
app/
├── main.py               # create_asgi_app() + dishka container composition
├── config.py             # dynaconf → pydantic models (typed sections)
├── errors.py             # typed app errors + unified error format (single file)
├── bootstrap/            # di.py, fastapi.py (setup), logging.py (structlog)
├── application/
│   ├── schemas.py        # pydantic models (Task, Plan, enums) — NO separate domain layer
│   └── interactors/      # business logic (renamed from "usecases")
├── infra/
│   ├── database/         # SQLAlchemy models, engine/session provider, gates
│   └── ...
└── presentation/
    └── fastapi/
        └── routes/       # thin routers (DishkaRoute)
```

### Specific choices

| Concern | Choice | Rationale |
|---|---|---|
| DI | **Dishka (mandatory)** | Reference core. Not FastAPI `Depends` — single container, `FromDishka` injection, async-resource lifecycle scales to Postgres/LLM infra. |
| Business logic | `@dataclass(slots=True)` callable classes named **Interactors** (not "usecases") | Same pattern as reference, renamed per team preference. |
| Domain layer | **Removed** | Reference separates entity ↔ ORM ↔ wire (needs both SQLAlchemy + pydantic). MVP: `application/schemas.py` pydantic models serve as both domain and API contract. |
| Config | **dynaconf + pydantic models** (NOT pydantic-settings) | `settings.toml` loaded by dynaconf, typed into pydantic section models. |
| DB | **SQLAlchemy (async) on SQLite** now; **psycopg3** in dependencies for Postgres later | SQLite for zero-setup MVP; psycopg3 (async) is the intended prod driver. Gateway pattern so Postgres swaps in without touching interactors. |
| Errors | Single `errors.py`, unified `{"error": {code, message, detail}}` | One handler, a few typed exceptions. No taxonomy yet. |
| Logging | structlog, consumer-routed | Cheap, matches reference. |
| Tracing | **Deferred** | No OTel/OpenTelemetry for MVP. |
| Migrations | `Base.metadata.create_all` + seed for MVP | Alembic deferred to Postgres rollout. |

### Interactor / request path

```
GET /api/plan
  → presentation/fastapi/routes/plan.py   (FromDishka[GetPlanInteractor])
  → application/interactors/get_plan.py    (@dataclass(slots=True), __call__)
  → infra/database/gates/plan.py           (PlanGateway, AsyncSession)
```

## Consequences

- Dishka container is composed in `bootstrap/di.py` with providers split per concern (DatabaseProvider, InteractorProvider...) — mirrors reference but ~4 providers, not 12.
- Interactors stay thin and testable: a dataclass with injected gateways/session, no framework coupling.
- SQLite now / Postgres later means the `PlanStore`-style gateway must stay behind the session — already satisfied by SQLAlchemy async session.
- Added `tests/` following reference pytest config: `asyncio_mode=auto`, `pythonpath=["src"]` analog, markers for integration.

## Alternatives considered

- **FastAPI `Depends` instead of Dishka** — rejected. Dishka is explicitly required as a core component for parity with the reference and future async-resource lifecycle.
- **pydantic-settings** — rejected in favor of dynaconf + pydantic models (reference parity, layered TOML envs).
- **Keeping a `domain/` layer** — rejected for MVP; no ORM↔entity↔wire separation needed yet. Re-introduce only when business invariants diverge from the wire contract.
- **Postgres from day one** — rejected; SQLite removes local setup friction for a demo-grade MVP.
