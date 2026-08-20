"""Excel importer tests — parsing, forward-scheduling, validation errors."""

from datetime import date
from io import BytesIO

import pytest
from openpyxl import Workbook

from app.application.errors import ExcelImportError
from app.infra.excel.importer import parse_plan_xlsx

START = date(2026, 9, 1)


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


def test_chain_and_parallel_branches_schedule() -> None:
    content = _xlsx(
        [
            ["Анализ", "сбор требований", "Alice", 3, ""],
            ["Дизайн", "", "Bob", 2, "Анализ"],
            ["Бэкенд", "API", "", "5 дней", "Дизайн"],
            ["Демо", "", "Alice", 1, "Бэкенд; Дизайн"],
        ]
    )
    tasks = parse_plan_xlsx(content, project_start=START)

    by_name = {t.name: t for t in tasks}
    assert [t.id for t in tasks] == ["T-1", "T-2", "T-3", "T-4"]

    assert by_name["Анализ"].start == START
    assert by_name["Анализ"].end == date(2026, 9, 3)  # inclusive: 3 days
    assert by_name["Анализ"].description == "сбор требований"
    assert by_name["Анализ"].assignee == "Alice"

    # Дизайн starts the day after Анализ ends
    assert by_name["Дизайн"].start == date(2026, 9, 4)
    assert by_name["Дизайн"].end == date(2026, 9, 5)

    # Бэкенд waits for Дизайн; "5 дней" parsed; assignee empty -> None
    assert by_name["Бэкенд"].start == date(2026, 9, 6)
    assert by_name["Бэкенд"].end == date(2026, 9, 10)
    assert by_name["Бэкенд"].assignee is None

    # Демо waits for the LATEST predecessor (Бэкенд), not Дизайн
    assert by_name["Демо"].start == date(2026, 9, 11)
    assert by_name["Демо"].end == date(2026, 9, 11)
    assert by_name["Демо"].dependencies == ["T-3", "T-2"]


def test_blank_rows_and_missing_duration_default() -> None:
    content = _xlsx(
        [
            ["Только имя", "", "", "", ""],
            ["", "", "", "", ""],  # blank row skipped
            ["Вторая", "", "", None, None],
        ]
    )
    tasks = parse_plan_xlsx(content, project_start=START)
    assert [t.name for t in tasks] == ["Только имя", "Вторая"]
    assert all(t.start == START for t in tasks)  # both root tasks


def test_cyclic_predecessors_rejected() -> None:
    content = _xlsx(
        [
            ["A", "", "", 1, "B"],
            ["B", "", "", 1, "A"],
        ]
    )
    with pytest.raises(ExcelImportError) as exc_info:
        parse_plan_xlsx(content, project_start=START)
    assert exc_info.value.detail is not None
    assert exc_info.value.detail["reason"] == "cyclic predecessors"


def test_unknown_predecessor_rejected() -> None:
    content = _xlsx([["A", "", "", 1, "Несуществующая"]])
    with pytest.raises(ExcelImportError) as exc_info:
        parse_plan_xlsx(content, project_start=START)
    assert exc_info.value.detail is not None
    assert exc_info.value.detail["reason"] == "unknown predecessor"


def test_missing_column_rejected() -> None:
    workbook = Workbook()
    sheet = workbook.active
    if sheet is None:
        raise RuntimeError("no active sheet")
    sheet.append(["задача", "исполнитель"])
    buffer = BytesIO()
    workbook.save(buffer)
    with pytest.raises(ExcelImportError) as exc_info:
        parse_plan_xlsx(buffer.getvalue(), project_start=START)
    assert exc_info.value.detail is not None
    assert exc_info.value.detail["reason"] == "missing column"


def test_no_task_rows_rejected() -> None:
    content = _xlsx([])
    with pytest.raises(ExcelImportError) as exc_info:
        parse_plan_xlsx(content, project_start=START)
    assert exc_info.value.detail is not None
    assert exc_info.value.detail["reason"] == "no task rows"


def test_not_a_xlsx_rejected() -> None:
    with pytest.raises(ExcelImportError) as exc_info:
        parse_plan_xlsx(b"this is definitely not an excel file", project_start=START)
    assert exc_info.value.detail is not None
    assert exc_info.value.detail["reason"] == "not a valid .xlsx file"
