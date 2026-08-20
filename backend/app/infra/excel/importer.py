"""Excel → Task parser (import side).

Reads the brief's column set — ``задача, описание, исполнитель, длительность,
предшественники`` — and forward-schedules start/end from durations and the
predecessor graph. Ids are generated (T-1..T-n) in row order; predecessors are
matched by task name. Dates are inclusive: a 3-day task starting Aug 1 ends
Aug 3.
"""

import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from io import BytesIO
from zipfile import BadZipFile

from openpyxl import load_workbook
from openpyxl.utils.exceptions import InvalidFileException
from openpyxl.worksheet.worksheet import Worksheet

from app.application.errors import ExcelImportError
from app.application.schemas import Task

COLUMNS = ("задача", "описание", "исполнитель", "длительность", "предшественники")
_DURATION_RE = re.compile(r"\d+")
_PREDECESSOR_SEPARATORS = re.compile(r"[;,]")


@dataclass(slots=True)
class _Row:
    number: int
    name: str
    description: str
    assignee: str | None
    duration: int
    predecessors: list[str]


def _fail(reason: str, **detail: object) -> ExcelImportError:
    return ExcelImportError(detail={"reason": reason, **detail})


def _cell_str(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value.strip()
    return str(value).strip()


def _parse_duration(value: object, row: int) -> int:
    text = _cell_str(value)
    if not text:
        return 1
    match = _DURATION_RE.search(text.replace(" ", ""))
    if match is None:
        raise _fail("bad duration", row=row, value=text)
    duration = int(match.group())
    if duration < 1:
        raise _fail("duration must be >= 1", row=row, value=text)
    return duration


def _parse_predecessors(value: object) -> list[str]:
    text = _cell_str(value)
    if not text:
        return []
    return [name.strip() for name in _PREDECESSOR_SEPARATORS.split(text) if name.strip()]


def _read_rows(sheet: Worksheet) -> Iterable[_Row]:
    rows = sheet.iter_rows(values_only=True)
    header = next(rows, None)
    if header is None:
        raise _fail("empty sheet")
    names = [_cell_str(cell).lower() for cell in header]
    for required in COLUMNS:
        if required not in names:
            raise _fail("missing column", column=required, found=names)
    indexes = {column: names.index(column) for column in COLUMNS}
    for number, row in enumerate(rows, start=2):
        if row is None or not _cell_str(row[indexes["задача"]]):
            continue  # skip blank rows
        yield _Row(
            number=number,
            name=_cell_str(row[indexes["задача"]]),
            description=_cell_str(row[indexes["описание"]]),
            assignee=_cell_str(row[indexes["исполнитель"]]) or None,
            duration=_parse_duration(row[indexes["длительность"]], number),
            predecessors=_parse_predecessors(row[indexes["предшественники"]]),
        )


def _forward_schedule(rows: list[_Row], project_start: date) -> list[Task]:
    """Kahn-style scheduling: a task starts the day after its last predecessor ends."""
    id_by_name = {row.name: f"T-{number}" for number, row in enumerate(rows, start=1)}
    row_by_id = {f"T-{number}": row for number, row in enumerate(rows, start=1)}
    deps: dict[str, list[str]] = {}
    for row in rows:
        unknown = [name for name in row.predecessors if name not in id_by_name]
        if unknown:
            raise _fail("unknown predecessor", row=row.number, names=unknown)
        deps[id_by_name[row.name]] = [id_by_name[name] for name in row.predecessors]

    starts: dict[str, date] = {}
    pending = set(row_by_id)
    while pending:
        ready = [task_id for task_id in pending if all(dep in starts for dep in deps[task_id])]
        if not ready:
            raise _fail("cyclic predecessors", tasks=sorted(pending))
        for task_id in sorted(ready):
            row = row_by_id[task_id]
            start = project_start
            for dep in deps[task_id]:
                dep_row = row_by_id[dep]
                candidate = starts[dep] + timedelta(days=dep_row.duration)
                start = max(start, candidate)
            starts[task_id] = start
            pending.discard(task_id)

    return [
        Task(
            id=id_by_name[row.name],
            name=row.name,
            description=row.description,
            assignee=row.assignee,
            start=starts[id_by_name[row.name]],
            end=starts[id_by_name[row.name]] + timedelta(days=row.duration - 1),
            dependencies=deps[id_by_name[row.name]],
        )
        for row in rows
    ]


def parse_plan_xlsx(content: bytes, project_start: date | None = None) -> list[Task]:
    """Parse an uploaded .xlsx into a fully scheduled list of Tasks."""
    start = project_start or datetime.now(tz=UTC).date()
    try:
        workbook = load_workbook(BytesIO(content), data_only=True)
    except (InvalidFileException, BadZipFile, KeyError, ValueError, OSError) as exc:
        raise _fail("not a valid .xlsx file", error=str(exc)) from exc
    try:
        if not workbook.worksheets:
            raise _fail("no sheets in workbook")
        rows = list(_read_rows(workbook.worksheets[0]))
    finally:
        workbook.close()
    if not rows:
        raise _fail("no task rows")
    return _forward_schedule(rows, start)
