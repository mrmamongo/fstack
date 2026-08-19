"""Business logic — thin, testable, framework-agnostic callables."""

from dataclasses import dataclass

from app.application.schemas import Plan
from app.infra.database.gates.plan import PlanGateway


@dataclass(slots=True)
class GetPlanInteractor:
    plan_gateway: PlanGateway

    async def __call__(self) -> Plan:
        tasks = await self.plan_gateway.list_tasks()
        return Plan(tasks=tasks)
