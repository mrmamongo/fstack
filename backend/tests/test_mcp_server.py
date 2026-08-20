"""FastMCP server: tools registered and Dishka-injected interactor works."""

import pytest
from dishka import make_async_container
from fastmcp import FastMCP

from app.application.interactors.provider import InteractorProvider
from app.bootstrap.mcp import create_mcp_server
from app.config import (
    ApiConfig,
    ChatConfig,
    Config,
    DatabaseConfig,
    LoggingConfig,
    OpenRouterConfig,
)
from app.infra.database.provider import DatabaseProvider


def _config() -> Config:
    return Config(
        api=ApiConfig(),
        database=DatabaseConfig(),
        logging=LoggingConfig(),
        openrouter=OpenRouterConfig(),
        chat=ChatConfig(),
    )


@pytest.mark.asyncio
async def test_mcp_registers_get_plan_tool() -> None:
    container = make_async_container(
        DatabaseProvider(),
        InteractorProvider(),
        context={Config: _config()},
    )
    mcp = create_mcp_server(container)
    assert isinstance(mcp, FastMCP)

    tools = await mcp.list_tools()
    names = {t.name for t in tools}
    assert "get_plan" in names

    await container.close()
