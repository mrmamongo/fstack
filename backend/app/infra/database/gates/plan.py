"""Plan data access — gateway pattern (ORM → pydantic)."""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.application.schemas import Task, TaskStatus
from app.infra.database.models import TaskModel


@dataclass(slots=True)
class PlanGateway:
    session: AsyncSession

    async def list_tasks(self) -> list[Task]:
        result = await self.session.execute(
            select(TaskModel).order_by(TaskModel.id)
        )
        return [self._to_task(row) for row in result.scalars()]

    @staticmethod
    def _to_task(row: TaskModel) -> Task:
        return Task(
            id=row.id,
            name=row.name,
            assignee=row.assignee,
            start=row.start,
            end=row.end,
            progress=row.progress,
            status=TaskStatus(row.status),
            dependencies=list(row.dependencies),
            priority=row.priority,
            notes=row.notes,
        )