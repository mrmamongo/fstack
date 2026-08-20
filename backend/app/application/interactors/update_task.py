"""UpdateTaskInteractor — partial task edit (task modal inline edits)."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.errors import PlanValidationError, TaskNotFoundError
from app.application.plan_rules import validate_dates, validate_progress
from app.application.schemas import Task, TaskPatch
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class UpdateTaskInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, task_id: str, patch: TaskPatch) -> Task:
        current = await self.gateway.get_task(task_id)
        changes = patch.model_dump(exclude_unset=True)

        if "name" in changes and not (changes["name"] or "").strip():
            raise PlanValidationError(detail={"reason": "name must not be empty"})
        if "priority" in changes and not 1 <= changes["priority"] <= 5:
            raise PlanValidationError(
                detail={"reason": "priority out of range", "priority": changes["priority"]}
            )

        start = changes.get("start", current.start)
        end = changes.get("end", current.end)
        if (
            ("start" in changes or "end" in changes)
            and isinstance(start, date)
            and isinstance(end, date)
        ):
            validate_dates(start, end)

        if "progress" in changes:
            validate_progress(changes["progress"])

        if "dependencies" in changes:
            deps = changes["dependencies"]
            missing = set(deps) - await self.gateway.existing_ids(deps)
            if missing:
                raise TaskNotFoundError(
                    detail={"task_id": min(missing), "reason": "dependency not found"}
                )
            # New cycle risk: this task gains deps that can already reach it.
            for dep in deps:
                if dep == task_id:
                    raise PlanValidationError(
                        detail={"reason": "self-dependency", "task_id": task_id}
                    )
                if await self.gateway.path_exists(start_node=dep, target_node=task_id):
                    raise PlanValidationError(detail={"reason": "circular dependency", "via": dep})

        if not changes:
            return current

        updated = await self.gateway.update_task(task_id, **changes)
        await self.session.commit()
        return updated
