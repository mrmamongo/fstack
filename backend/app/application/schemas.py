"""API contract models — also the domain model for MVP (no separate layer)."""

from datetime import date
from enum import StrEnum

from pydantic import BaseModel, ConfigDict


class TaskStatus(StrEnum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"
    BLOCKED = "blocked"


class Task(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    description: str = ""  # from Excel "описание"
    assignee: str | None = None
    start: date
    end: date
    progress: int = 0
    status: TaskStatus = TaskStatus.TODO
    dependencies: list[str] = []
    priority: int = 3
    notes: str = ""


class Plan(BaseModel):
    tasks: list[Task]


class TaskPatch(BaseModel):
    """Partial update contract for PATCH /api/plan/tasks/{id} — unset fields stay."""

    model_config = ConfigDict(extra="forbid")

    name: str | None = None
    description: str | None = None
    assignee: str | None = None
    start: date | None = None
    end: date | None = None
    progress: int | None = None
    status: TaskStatus | None = None
    dependencies: list[str] | None = None
    priority: int | None = None
    notes: str | None = None
