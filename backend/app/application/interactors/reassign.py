"""ReassignInteractor — change the assignee."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class ReassignInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str, assignee: str) -> Task:
        await self.gateway.get_task(task_id)
        updated = await self.gateway.update_task(task_id, assignee=assignee)
        await self.session.commit()
        return updated
