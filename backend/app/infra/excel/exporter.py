"""Task list → .xlsx writer (export side).

Writes the brief's column set — ``задача, описание, исполнитель, длительность,
предшественники``. ``длительность`` is derived from inclusive dates
(``end - start + 1``); ``предшественники`` are dependency names joined with
``"; "`` (the importer splits on ``;`` or ``,``, so the roundtrip is lossless).
"""

from io import BytesIO

from openpyxl import Workbook

from app.application.schemas import Task

COLUMNS = ("задача", "описание", "исполнитель", "длительность", "предшественники")


def plan_to_xlsx(tasks: list[Task]) -> bytes:
    """Serialize a task list into .xlsx bytes."""
    workbook = Workbook()
    sheet = workbook.active
    if sheet is None:
        raise RuntimeError("openpyxl workbook has no active sheet")
    sheet.title = "План"
    sheet.append(list(COLUMNS))
    name_by_id = {task.id: task.name for task in tasks}
    for task in tasks:
        duration = (task.end - task.start).days + 1
        predecessors = "; ".join(name_by_id[dep] for dep in task.dependencies if dep in name_by_id)
        sheet.append([task.name, task.description, task.assignee or "", duration, predecessors])
    buffer = BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()
