"""Chat agent assembly — pydantic-ai Agent over the in-process FastMCP server.

The agent connects to the same FastMCP instance that is mounted at ``/mcp``
via an in-memory ``MCPToolset`` (no network hop). The system prompt is a
jinja2 template whose path lives in config (``chat.system_prompt_template``).
Returns ``None`` when the API key is not configured (grace mode: the chat
route answers ``{"enabled": false}`` and the frontend hides the panel).
"""

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastmcp import FastMCP
from jinja2 import Template
from pydantic_ai import Agent
from pydantic_ai.mcp import MCPToolset
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

from app.config import ChatConfig, OpenRouterConfig

# How many times the model may retry a tool call that raised (validation
# errors, transient failures). The system prompt also tells the model to
# self-correct; this caps the physical retry loop so a stuck tool call
# eventually surfaces instead of silently giving up after one attempt.
AGENT_RETRIES = 5


def render_system_prompt(chat: ChatConfig) -> str:
    """Render the system-prompt jinja2 template from the configured path."""
    source = Path(chat.system_prompt_template).read_text(encoding="utf-8")
    return Template(source).render(today=datetime.now(tz=UTC).date().isoformat())


def create_chat_agent(
    openrouter: OpenRouterConfig,
    chat: ChatConfig,
    mcp: FastMCP,
) -> Agent[Any, Any] | None:
    """Build the agent, or return None in grace mode (no API key)."""
    if not openrouter.api_key:
        return None
    model = OpenAIChatModel(
        openrouter.model,
        provider=OpenAIProvider(
            api_key=openrouter.api_key,
            base_url=openrouter.base_url,
        ),
    )
    return Agent(
        model,
        toolsets=[MCPToolset(mcp)],
        instructions=render_system_prompt(chat),
        retries=AGENT_RETRIES,
    )
