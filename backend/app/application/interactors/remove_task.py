"""RemoveTaskInteractor — delete a task and drop dangling dependency edges."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class RemoveTaskInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str) -> None:
        await self.gateway.get_task(task_id)  # 404 if missing
        await self.gateway.remove_task(task_id)
        for dependent in await self.gateway.get_dependents(task_id):
            await self.gateway.update_task(
                dependent.id, dependencies=[d for d in dependent.dependencies if d != task_id]
            )
        await self.session.commit()
