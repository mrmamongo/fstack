"""FastMCP server assembly — mirrors bootstrap/di.py for the MCP layer.

Builds the FastMCP server wired to the shared Dishka container (same container
as the FastAPI app): ``setup_dishka`` associates it, ``dishka_lifespan`` closes
it on shutdown, and tools are registered from ``presentation.fastmcp.tools``.
"""

from dishka import AsyncContainer
from dishka_fastmcp import dishka_lifespan, setup_dishka
from fastmcp import FastMCP

from app.presentation.fastmcp.tools import register_tools


def create_mcp_server(container: AsyncContainer) -> FastMCP:
    mcp = FastMCP(
        "fstack",
        instructions=(
            "Plan editing tools for the fstack project planner. "
            "The LLM edits the plan by calling these tools."
        ),
        version="0.1.0",
        lifespan=dishka_lifespan(container),
    )
    setup_dishka(container, mcp)
    register_tools(mcp)
    return mcp
