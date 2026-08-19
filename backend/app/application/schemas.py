"""API contract models — also the domain model for MVP (no separate layer)."""

from datetime import date
from enum import StrEnum

from pydantic import BaseModel


class TaskStatus(StrEnum):
    TODO = "todo"
    IN_PROGRESS = "in_progress"
    DONE = "done"
    BLOCKED = "blocked"


class Task(BaseModel):
    id: str
    name: str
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
