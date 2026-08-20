# syntax=docker/dockerfile:1
# Backend: FastAPI + Dishka + FastMCP. Multi-stage, uv-managed.

FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS base
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PROJECT_ENVIRONMENT=/app/.venv

WORKDIR /app

# Install project + deps first for better layer caching
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

# Copy project
COPY . .

EXPOSE 8000

# Migrations run on startup (schema owned by alembic, never create_all),
# then launch the API. Use .venv binaries directly to avoid uv re-sync.
CMD ["sh", "-c", "/app/.venv/bin/alembic upgrade head && /app/.venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000"]
