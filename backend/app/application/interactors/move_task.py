"""MoveTaskInteractor — shift a task to new dates."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.plan_rules import validate_dates
from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class MoveTaskInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str, new_start: date, new_end: date | None = None) -> Task:
        task = await self.gateway.get_task(task_id)
        end = new_end or new_start + (task.end - task.start)
        validate_dates(new_start, end)
        moved = await self.gateway.update_task(task_id, start=new_start, end=end)
        await self.session.commit()
        return moved
