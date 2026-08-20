"""AddTaskInteractor — create a task (id and default dates derived)."""

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.errors import TaskNotFoundError
from app.application.plan_rules import validate_dates
from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class AddTaskInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(
        self,
        name: str,
        start: date | None = None,
        end: date | None = None,
        assignee: str | None = None,
        dependencies: list[str] | None = None,
    ) -> Task:
        deps = dependencies or []
        missing = set(deps) - await self.gateway.existing_ids(deps)
        if missing:
            raise TaskNotFoundError(
                detail={"task_id": min(missing), "reason": "dependency not found"}
            )
        # A brand-new task has no dependents, so new edges cannot close a cycle.
        today = datetime.now(tz=UTC).date()
        actual_start = start or ((await self.gateway.max_end() or today) + timedelta(days=1))
        actual_end = end or actual_start + timedelta(days=1)
        validate_dates(actual_start, actual_end)
        task = Task(
            id=f"T-{await self.gateway.next_task_number()}",
            name=name,
            assignee=assignee,
            start=actual_start,
            end=actual_end,
            dependencies=deps,
        )
        await self.gateway.add_task(task)
        await self.session.commit()
        return task
