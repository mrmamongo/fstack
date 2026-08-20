"""MCP tool definitions — thin wrappers over application interactors.

Each tool follows the FastAPI-route pattern: parse args, call an interactor
injected from Dishka, return a schema. ``@inject`` (inner) strips the
``FromDishka`` parameter from the signature, so the LLM only sees the real
client-facing args. Injected params come first (they carry no defaults).

Scope semantics (verified live): every tool-call resolves in its own REQUEST
scope with a fresh ``AsyncSession``; interactors commit inside, dishka closes
the session on scope exit.
"""

from datetime import date

from dishka_fastmcp import FromDishka, inject
from fastmcp import FastMCP

from app.application.interactors.add_task import AddTaskInteractor
from app.application.interactors.get_plan import GetPlanInteractor
from app.application.interactors.move_task import MoveTaskInteractor
from app.application.interactors.reassign import ReassignInteractor
from app.application.interactors.remove_task import RemoveTaskInteractor
from app.application.interactors.set_dependency import SetDependencyInteractor
from app.application.interactors.set_progress import SetProgressInteractor
from app.application.schemas import Plan, Task


def register_tools(mcp: FastMCP) -> None:
    """Register all plan tools on the given FastMCP server."""

    @mcp.tool
    @inject
    async def get_plan(interactor: FromDishka[GetPlanInteractor]) -> Plan:
        """Return the current project plan (all tasks)."""
        return await interactor()

    @mcp.tool
    @inject
    async def move_task(
        interactor: FromDishka[MoveTaskInteractor],
        task_id: str,
        new_start: date,
        new_end: date | None = None,
    ) -> Task:
        """Move a task to new dates. Omit new_end to keep the current duration."""
        return await interactor(task_id, new_start, new_end)

    @mcp.tool
    @inject
    async def add_task(
        interactor: FromDishka[AddTaskInteractor],
        name: str,
        start: date | None = None,
        end: date | None = None,
        assignee: str | None = None,
        dependencies: list[str] | None = None,
    ) -> Task:
        """Add a new task. Dates default to right after the current plan end."""
        return await interactor(name, start, end, assignee, dependencies)

    @mcp.tool
    @inject
    async def remove_task(
        interactor: FromDishka[RemoveTaskInteractor],
        task_id: str,
    ) -> str:
        """Remove a task and drop dependency edges pointing to it."""
        await interactor(task_id)
        return f"removed {task_id}"

    @mcp.tool
    @inject
    async def set_dependency(
        interactor: FromDishka[SetDependencyInteractor],
        task_id: str,
        depends_on: str,
        action: str,
    ) -> Task:
        """Add or remove a predecessor edge; action is 'add' or 'remove'."""
        return await interactor(task_id, depends_on, action)

    @mcp.tool
    @inject
    async def reassign(
        interactor: FromDishka[ReassignInteractor],
        task_id: str,
        assignee: str,
    ) -> Task:
        """Reassign a task to another person."""
        return await interactor(task_id, assignee)

    @mcp.tool
    @inject
    async def set_progress(
        interactor: FromDishka[SetProgressInteractor],
        task_id: str,
        progress: int,
    ) -> Task:
        """Set task progress percentage (0-100)."""
        return await interactor(task_id, progress)
