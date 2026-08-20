"""Plan data access — gateway pattern (ORM ↔ pydantic), targeted SQL only.

No full-table loads for lookups: single-row selects by PK, ``json_each`` for
dependency membership, and a recursive CTE for reachability checks. Row →
``Task`` conversion is pydantic's job (``model_validate``).
"""

import json
from dataclasses import dataclass
from datetime import date

from sqlalchemy import Integer, cast, delete, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.application.errors import TaskNotFoundError
from app.application.schemas import Task
from app.infra.database.models import TaskModel

_DEPENDENTS_SQL = text(
    "SELECT * FROM tasks "
    "WHERE EXISTS (SELECT 1 FROM json_each(tasks.dependencies) je WHERE je.value = :tid)"
)

# Upstream reachability: walk predecessors of ``start_node``; UNION dedupes visited.
_PATH_EXISTS_SQL = text(
    "WITH RECURSIVE up(node) AS ("
    "  SELECT :start_node "
    "  UNION "
    "  SELECT je.value FROM up JOIN tasks t ON t.id = up.node, "
    "  json_each(COALESCE(t.dependencies, '[]')) AS je"
    ") SELECT EXISTS(SELECT 1 FROM up WHERE node = :target_node)"
)

_NEXT_TASK_NUMBER_SQL = text(
    "SELECT COALESCE(MAX(CAST(SUBSTR(id, 3) AS INTEGER)), 0) FROM tasks WHERE id LIKE 'T-%'"
)

_MAX_END_SQL = text("SELECT MAX(end) FROM tasks")


@dataclass(slots=True)
class PlanGateway:
    session: AsyncSession

    async def list_tasks(self) -> list[Task]:
        result = await self.session.execute(
            select(TaskModel).order_by(cast(func.substr(TaskModel.id, 3), Integer))
        )
        return [Task.model_validate(row) for row in result.scalars()]

    async def get_task(self, task_id: str) -> Task:
        return Task.model_validate(await self._get_model(task_id))

    async def get_dependencies(self, task_id: str) -> list[str]:
        model = await self._get_model(task_id)
        return list(model.dependencies)

    async def existing_ids(self, ids: list[str]) -> set[str]:
        if not ids:
            return set()
        result = await self.session.execute(select(TaskModel.id).where(TaskModel.id.in_(ids)))
        return {row[0] for row in result.all()}

    async def get_dependents(self, task_id: str) -> list[Task]:
        result = await self.session.execute(_DEPENDENTS_SQL, {"tid": task_id})
        tasks: list[Task] = []
        for row in result.mappings():
            data = dict(row)
            # raw SQL: aiosqlite returns JSON columns as strings (Postgres: lists)
            if isinstance(data.get("dependencies"), str):
                data["dependencies"] = json.loads(data["dependencies"])
            tasks.append(Task.model_validate(data))
        return tasks

    async def path_exists(self, start_node: str, target_node: str) -> bool:
        hit = await self.session.scalar(
            _PATH_EXISTS_SQL, {"start_node": start_node, "target_node": target_node}
        )
        return bool(hit)

    async def next_task_number(self) -> int:
        current = await self.session.scalar(_NEXT_TASK_NUMBER_SQL)
        return int(current or 0) + 1

    async def max_end(self) -> date | None:
        return await self.session.scalar(_MAX_END_SQL)

    async def add_task(self, task: Task) -> Task:
        self.session.add(TaskModel(**task.model_dump()))
        return task

    async def replace_plan(self, tasks: list[Task]) -> None:
        """Delete everything and insert the given tasks (import semantics)."""
        await self.session.execute(delete(TaskModel))
        self.session.add_all(TaskModel(**task.model_dump()) for task in tasks)

    async def remove_task(self, task_id: str) -> None:
        await self.session.delete(await self._get_model(task_id))

    async def update_task(self, task_id: str, **changes: object) -> Task:
        model = await self._get_model(task_id)
        for field, value in changes.items():
            setattr(model, field, value)
        await self.session.flush()
        return Task.model_validate(model)

    async def _get_model(self, task_id: str) -> TaskModel:
        model = await self.session.get(TaskModel, task_id)
        if model is None:
            raise TaskNotFoundError(detail={"task_id": task_id})
        return model
