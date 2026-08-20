"""Import/export interactor tests — replace semantics + xlsx bytes roundtrip."""

from datetime import UTC, date, datetime, timedelta
from io import BytesIO

import pytest
from openpyxl import Workbook
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.application.interactors.export_plan import ExportPlanInteractor
from app.application.interactors.get_plan import GetPlanInteractor
from app.application.interactors.import_plan import ImportPlanInteractor
from app.infra.database.base import Base
from app.infra.database.gates.plan import PlanGateway
from app.infra.database.seed import seed_if_empty
from app.infra.excel.importer import parse_plan_xlsx


def _xlsx(rows: list[list[object]]) -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    if sheet is None:
        raise RuntimeError("no active sheet")
    sheet.append(["задача", "описание", "исполнитель", "длительность", "предшественники"])
    for row in rows:
        sheet.append(row)
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


@pytest.mark.asyncio
async def test_import_replaces_whole_plan() -> None:
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)

    async with factory() as session:
        await seed_if_empty(session)  # 6 seed tasks

    async with factory() as session:
        imported = await ImportPlanInteractor(PlanGateway(session), session)(
            _xlsx(
                [
                    ["Опрос клиентов", "интервью", "Аня", 2, ""],
                    ["Отчёт", "сводка", "Борис", 3, "Опрос клиентов"],
                ]
            )
        )

    today = datetime.now(tz=UTC).date()
    assert [t.name for t in imported] == ["Опрос клиентов", "Отчёт"]
    assert imported[0].start == today
    assert imported[0].end == today + timedelta(days=1)  # inclusive 2 days
    assert imported[1].dependencies == ["T-1"]

    async with factory() as session:  # seed fully replaced
        plan = await GetPlanInteractor(PlanGateway(session))()
        assert [t.name for t in plan.tasks] == ["Опрос клиентов", "Отчёт"]

    async with factory() as session:
        content = await ExportPlanInteractor(PlanGateway(session))()
    reparsed = parse_plan_xlsx(content, project_start=date(2026, 9, 1))
    assert [t.name for t in reparsed] == ["Опрос клиентов", "Отчёт"]
    assert reparsed[1].dependencies == ["T-1"]

    await engine.dispose()
