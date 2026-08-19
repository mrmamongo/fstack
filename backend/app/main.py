"""FastAPI entrypoint.

``create_asgi_app`` assembles the app + Dishka container; module-level
``app`` is the ASGI target for uvicorn (``uvicorn app.main:app``).
"""

from dishka.integrations.fastapi import setup_dishka
from fastapi import FastAPI

from app.bootstrap.di import create_container
from app.bootstrap.fastapi import build_lifespan, setup_fastapi
from app.config import get_config


def create_asgi_app() -> FastAPI:
    config = get_config()
    container = create_container(config)
    app = setup_fastapi(config.api, build_lifespan(container))
    setup_dishka(container, app)
    return app


app = create_asgi_app()
