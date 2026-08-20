"""SetDependencyInteractor — add/remove a predecessor edge (cycle-safe)."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.errors import PlanValidationError
from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class SetDependencyInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str, depends_on: str, action: str) -> Task:
        await self.gateway.get_task(task_id)
        await self.gateway.get_task(depends_on)
        current = await self.gateway.get_dependencies(task_id)
        if action == "add":
            if depends_on in current:
                raise PlanValidationError(
                    detail={"reason": "dependency already exists", "dep": depends_on}
                )
            if await self.gateway.path_exists(depends_on, task_id):
                raise PlanValidationError(
                    detail={"reason": "cyclic dependency", "task": task_id, "dep": depends_on}
                )
            new_deps = [*current, depends_on]
        elif action == "remove":
            if depends_on not in current:
                raise PlanValidationError(
                    detail={"reason": "dependency not present", "dep": depends_on}
                )
            new_deps = [d for d in current if d != depends_on]
        else:
            raise PlanValidationError(
                detail={"reason": "action must be add|remove", "action": action}
            )
        updated = await self.gateway.update_task(task_id, dependencies=new_deps)
        await self.session.commit()
        return updated
