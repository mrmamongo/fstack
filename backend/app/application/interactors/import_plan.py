"""ImportPlanInteractor — parse an uploaded .xlsx and REPLACE the whole plan."""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from app.application.schemas import Task
from app.infra.database.gates.plan import PlanGateway
from app.infra.excel.importer import parse_plan_xlsx


@dataclass(slots=True)
class ImportPlanInteractor:
    gateway: PlanGateway
    session: AsyncSession

    async def __call__(self, content: bytes) -> list[Task]:
        tasks = parse_plan_xlsx(content)
        await self.gateway.replace_plan(tasks)
        await self.session.commit()
        return tasks
