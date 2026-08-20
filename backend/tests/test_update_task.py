"""UpdateTaskInteractor — partial edits, validation, cycle guard."""

from datetime import date

import pytest
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.application.errors import PlanValidationError, TaskNotFoundError
from app.application.interactors.update_task import UpdateTaskInteractor
from app.application.schemas import TaskPatch
from app.infra.database.base import Base
from app.infra.database.gates.plan import PlanGateway
from app.infra.database.seed import seed_if_empty


@pytest.mark.asyncio
async def test_patch_renames_and_reassigns() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        await seed_if_empty(session)

    async with sessions() as session:
        updated = await UpdateTaskInteractor(gateway=PlanGateway(session), session=session)(
            "T-1", TaskPatch(name="Переименование", assignee="Dave")
        )

    assert updated.name == "Переименование"
    assert updated.assignee == "Dave"
    assert updated.start == date(2026, 8, 1)  # untouched
    await engine.dispose()


@pytest.mark.asyncio
async def test_patch_validates_dates_and_progress() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        await seed_if_empty(session)

    async with sessions() as session:
        interactor = UpdateTaskInteractor(gateway=PlanGateway(session), session=session)
        with pytest.raises(PlanValidationError):
            await interactor("T-1", TaskPatch(end=date(2026, 7, 30)))
        with pytest.raises(PlanValidationError):
            await interactor("T-1", TaskPatch(progress=150))
    await engine.dispose()


@pytest.mark.asyncio
async def test_patch_rejects_missing_task_and_cycle() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions() as session:
        await seed_if_empty(session)

    async with sessions() as session:
        interactor = UpdateTaskInteractor(gateway=PlanGateway(session), session=session)
        with pytest.raises(TaskNotFoundError):
            await interactor("T-404", TaskPatch(name="x"))
        # T-1 <- T-2 (seed): making T-1 depend on T-2 closes a cycle
        with pytest.raises(PlanValidationError):
            await interactor("T-1", TaskPatch(dependencies=["T-2"]))
    await engine.dispose()
