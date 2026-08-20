"""Chat HTTP surface — AGUI SSE endpoint (TanStack AI wire protocol).

``POST /api/chat`` accepts an AG-UI ``RunAgentInput`` and streams AGUI events
back over SSE — exactly what ``@tanstack/ai-client``'s
``fetchServerSentEvents`` parses. ``GET /api/chat`` lets the frontend probe
whether the chat is enabled (grace mode: no API key → ``enabled: false``).
"""

from typing import Any

from fastapi import APIRouter
from pydantic_ai import Agent
from pydantic_ai.ui.ag_ui import AGUIAdapter
from starlette.requests import Request
from starlette.responses import Response


def build_chat_router(agent: Agent[Any, Any] | None) -> APIRouter:
    """Build the chat router; the SSE route exists only in enabled mode."""
    router = APIRouter()

    @router.get("/chat")
    async def chat_status() -> dict[str, bool]:
        return {"enabled": agent is not None}

    if agent is not None:

        @router.post("/chat")
        async def chat(request: Request) -> Response:
            return await AGUIAdapter.dispatch_request(request, agent=agent)

    return router
