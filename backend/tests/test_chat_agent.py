"""Chat assembly — system prompt renders from the jinja2 template."""

from app.bootstrap.chat import render_system_prompt
from app.config import ChatConfig


def test_system_prompt_renders_template() -> None:
    prompt = render_system_prompt(ChatConfig())
    assert "plan-editing assistant" in prompt
    assert "get_plan" in prompt
    assert "move_task" in prompt
    # jinja2 context variable substituted
    from datetime import UTC, datetime

    assert datetime.now(tz=UTC).date().isoformat() in prompt


def test_grace_mode_without_key() -> None:
    from fastmcp import FastMCP

    from app.bootstrap.chat import create_chat_agent
    from app.config import OpenRouterConfig

    agent = create_chat_agent(OpenRouterConfig(api_key=None), ChatConfig(), FastMCP("t"))
    assert agent is None
