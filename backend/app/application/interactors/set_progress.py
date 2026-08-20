"""SetProgressInteractor — update completion percentage."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.plan_rules import validate_progress
from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class SetProgressInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str, progress: int) -> Task:
        await self.gateway.get_task(task_id)
        validate_progress(progress)
        updated = await self.gateway.update_task(task_id, progress=progress)
        await self.session.commit()
        return updated
