"""Seed data — inserted on startup only when the tasks table is empty."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database.models import TaskModel

SEED_TASKS: list[dict] = [
    {
        "id": "T-1",
        "name": "Discovery & requirements",
        "assignee": "Alice",
        "start": date(2026, 8, 1),
        "end": date(2026, 8, 5),
        "progress": 100,
        "status": "done",
        "dependencies": [],
        "priority": 5,
        "notes": "",
    },
    {
        "id": "T-2",
        "name": "Backend scaffold (FastAPI)",
        "assignee": "Bob",
        "start": date(2026, 8, 4),
        "end": date(2026, 8, 12),
        "progress": 70,
        "status": "in_progress",
        "dependencies": ["T-1"],
        "priority": 4,
        "notes": "",
    },
    {
        "id": "T-3",
        "name": "Gantt chart UI",
        "assignee": "Charlie",
        "start": date(2026, 8, 8),
        "end": date(2026, 8, 18),
        "progress": 40,
        "status": "in_progress",
        "dependencies": ["T-1"],
        "priority": 4,
        "notes": "",
    },
    {
        "id": "T-4",
        "name": "Excel import/export",
        "assignee": "Alice",
        "start": date(2026, 8, 12),
        "end": date(2026, 8, 20),
        "progress": 0,
        "status": "todo",
        "dependencies": ["T-2"],
        "priority": 3,
        "notes": "",
    },
    {
        "id": "T-5",
        "name": "Chat plan-editing agent",
        "assignee": "Bob",
        "start": date(2026, 8, 18),
        "end": date(2026, 8, 28),
        "progress": 0,
        "status": "todo",
        "dependencies": ["T-2", "T-4"],
        "priority": 2,
        "notes": "",
    },
    {
        "id": "T-6",
        "name": "Task detail modal",
        "assignee": "Charlie",
        "start": date(2026, 8, 20),
        "end": date(2026, 8, 25),
        "progress": 0,
        "status": "todo",
        "dependencies": ["T-3"],
        "priority": 3,
        "notes": "",
    },
]


async def seed_if_empty(session: AsyncSession) -> None:
    """Insert seed rows only if the tasks table is empty."""
    count = await session.scalar(select(func.count()).select_from(TaskModel))
    if count:
        return
    session.add_all(TaskModel(**row) for row in SEED_TASKS)
    await session.commit()
