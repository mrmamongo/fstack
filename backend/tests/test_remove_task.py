"""RemoveTaskInteractor — deletes a task and cleans dangling deps."""

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.application.errors import TaskNotFoundError
from app.application.interactors.get_plan import GetPlanInteractor
from app.application.interactors.remove_task import RemoveTaskInteractor
from app.infra.database.base import Base
from app.infra.database.gates.plan import PlanGateway
from app.infra.database.seed import seed_if_empty


@pytest.mark.asyncio
async def test_remove_drops_dangling_dependencies() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        await seed_if_empty(session)

    async with sessions() as session:
        await RemoveTaskInteractor(gateway=PlanGateway(session), session=session)("T-1")

    async with sessions() as session:
        plan = await GetPlanInteractor(plan_gateway=PlanGateway(session))()
    assert all(task.id != "T-1" for task in plan.tasks)
    # T-2 and T-3 depended on T-1 in the seed — edges must be gone
    for task in plan.tasks:
        assert "T-1" not in task.dependencies

    async with sessions() as session:
        with pytest.raises(TaskNotFoundError):
            await RemoveTaskInteractor(gateway=PlanGateway(session), session=session)("T-1")
    await engine.dispose()
