"""Excel roundtrip: parse → export → parse reproduces the plan."""

from datetime import date
from io import BytesIO

from openpyxl import Workbook, load_workbook

from app.infra.excel.exporter import plan_to_xlsx
from app.infra.excel.importer import parse_plan_xlsx

START = date(2026, 9, 1)


def _source_xlsx() -> bytes:
    workbook = Workbook()
    sheet = workbook.active
    if sheet is None:
        raise RuntimeError("no active sheet")
    sheet.append(["задача", "описание", "исполнитель", "длительность", "предшественники"])
    sheet.append(["Анализ", "требования", "Alice", 3, ""])
    sheet.append(["Дизайн", "макеты", "Bob", 2, "Анализ"])
    sheet.append(["Бэкенд", "API", "Carol", 5, "Дизайн"])
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


def test_export_import_roundtrip() -> None:
    original = parse_plan_xlsx(_source_xlsx(), project_start=START)

    exported = plan_to_xlsx(original)
    assert isinstance(exported, bytes)

    # exported file has the TZ header
    sheet = load_workbook(BytesIO(exported)).active
    assert sheet is not None
    header = [cell.value for cell in next(sheet.iter_rows(max_row=1))]
    assert header == ["задача", "описание", "исполнитель", "длительность", "предшественники"]

    reparsed = parse_plan_xlsx(exported, project_start=START)

    assert len(reparsed) == len(original)
    for before, after in zip(original, reparsed, strict=True):
        assert after.id == before.id  # export order = id order → ids regenerate the same
        assert after.name == before.name
        assert after.description == before.description
        assert after.assignee == before.assignee
        assert after.start == before.start
        assert after.end == before.end  # duration preserved through export
        assert after.dependencies == before.dependencies  # names resolvable → same ids
