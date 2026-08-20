"""ExportPlanInteractor — serialize the current plan to .xlsx bytes."""

from dataclasses import dataclass

from app.infra.database.gates.plan import PlanGateway
from app.infra.excel.exporter import plan_to_xlsx


@dataclass(slots=True)
class ExportPlanInteractor:
    gateway: PlanGateway

    async def __call__(self) -> bytes:
        return plan_to_xlsx(await self.gateway.list_tasks())
