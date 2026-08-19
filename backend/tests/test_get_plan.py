"""GetPlanInteractor returns seeded tasks from an in-memory sqlite DB."""

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.application.interactors.get_plan import GetPlanInteractor
from app.infra.database.base import Base
from app.infra.database.gates.plan import PlanGateway
from app.infra.database.seed import SEED_TASKS


@pytest.mark.asyncio
async def test_get_plan_returns_seeded_tasks() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    async with session_factory() as session:
        from app.infra.database.seed import seed_if_empty

        await seed_if_empty(session)

    async with session_factory() as session:
        interactor = GetPlanInteractor(plan_gateway=PlanGateway(session))
        plan = await interactor()

    assert len(plan.tasks) == len(SEED_TASKS)
    assert plan.tasks[0].id == "T-1"
    assert plan.tasks[0].status.value == "done"

    await engine.dispose()
