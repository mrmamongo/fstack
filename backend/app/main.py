"""FastAPI entrypoint.

``create_asgi_app`` assembles the app + Dishka container + FastMCP server;
module-level ``app`` is the ASGI target for uvicorn (``uvicorn app.main:app``).
"""

from dishka.integrations.fastapi import setup_dishka
from fastapi import FastAPI
from fastmcp.utilities.lifespan import combine_lifespans

from app.bootstrap.chat import create_chat_agent
from app.bootstrap.di import create_container
from app.bootstrap.fastapi import build_lifespan, setup_fastapi
from app.bootstrap.mcp import create_mcp_server
from app.config import get_config
from app.presentation.fastapi.routes.chat import build_chat_router


def create_asgi_app() -> FastAPI:
    config = get_config()
    container = create_container(config)

    # FastMCP server (mounted under /mcp) shares the same Dishka container.
    # http_app path="/" so the streamable-http endpoint lands at /mcp/ after mount.
    mcp = create_mcp_server(container)
    mcp_app = mcp.http_app(path="/")

    app = setup_fastapi(
        config.api,
        combine_lifespans(build_lifespan(container), mcp_app.lifespan),
    )
    agent = create_chat_agent(config.openrouter, config.chat, mcp)
    app.include_router(build_chat_router(agent), prefix="/api")
    app.mount("/mcp", mcp_app)
    setup_dishka(container, app)
    return app


app = create_asgi_app()
