"""FastAPI app assembly — routers, exception handlers, CORS, lifespan."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from app.application.errors import AppError
from app.config import ApiConfig
from app.infra.database.seed import seed_if_empty
from app.presentation.fastapi.routes.health import ROUTER as health_router
from app.presentation.fastapi.routes.plan import ROUTER as plan_router


def setup_fastapi(
    config: ApiConfig,
    app_lifespan: Any,
) -> FastAPI:
    app = FastAPI(
        title=config.project_name,
        debug=config.debug,
        lifespan=app_lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=config.allow_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(plan_router, prefix="/api")
    return app


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _handle_app_error(
        request: Request, exc: AppError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.code,
                    "message": exc.message,
                    "detail": exc.detail,
                }
            },
        )


def build_lifespan(container: Any) -> Any:
    @asynccontextmanager
    async def _lifespan(_app: FastAPI) -> AsyncIterator[None]:
        # Schema is owned by alembic (see AGENTS.md): run `uv run alembic
        # upgrade head` before starting. Lifespan only seeds data.
        engine = await container.get(AsyncEngine)
        session_factory = async_sessionmaker(engine, expire_on_commit=False)
        async with session_factory() as session:
            await seed_if_empty(session)
        yield

    return _lifespan