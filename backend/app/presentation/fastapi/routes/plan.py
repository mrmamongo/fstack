"""Thin HTTP layer — parse request, call interactor, return schema."""

from dishka import FromDishka
from dishka.integrations.fastapi import DishkaRoute
from fastapi import APIRouter, Response, UploadFile

from app.application.interactors.add_task import AddTaskInteractor
from app.application.interactors.export_plan import ExportPlanInteractor
from app.application.interactors.get_plan import GetPlanInteractor
from app.application.interactors.import_plan import ImportPlanInteractor
from app.application.interactors.remove_task import RemoveTaskInteractor
from app.application.interactors.update_task import UpdateTaskInteractor
from app.application.schemas import Plan, Task, TaskPatch

ROUTER = APIRouter(route_class=DishkaRoute)

XLSX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@ROUTER.get("/plan")
async def get_plan(
    interactor: FromDishka[GetPlanInteractor],
) -> Plan:
    return await interactor()


@ROUTER.patch("/plan/tasks/{task_id}")
async def patch_task(
    interactor: FromDishka[UpdateTaskInteractor],
    task_id: str,
    patch: TaskPatch,
) -> Task:
    """Inline edit from the task modal — unset fields stay untouched."""
    return await interactor(task_id, patch)


@ROUTER.delete("/plan/tasks/{task_id}", status_code=204)
async def delete_task(
    interactor: FromDishka[RemoveTaskInteractor],
    task_id: str,
) -> Response:
    """Delete a task; dangling dependency edges are dropped (interactor)."""
    await interactor(task_id)
    return Response(status_code=204)


@ROUTER.post("/plan/tasks")
async def create_task(
    interactor: FromDishka[AddTaskInteractor],
    task: TaskPatch,
) -> Task:
    """Create a task (drag-create draft); only name/dates/assignee/deps apply."""
    return await interactor(
        name=task.name or "Новая задача",
        start=task.start,
        end=task.end,
        assignee=task.assignee,
        dependencies=task.dependencies,
    )


@ROUTER.post("/plan/import")
async def import_plan(
    interactor: FromDishka[ImportPlanInteractor],
    file: UploadFile,
) -> Plan:
    """Upload a .xlsx (columns per brief) — replaces the whole plan."""
    content = await file.read()
    tasks = await interactor(content)
    return Plan(tasks=tasks)


@ROUTER.get("/plan/export")
async def export_plan(
    interactor: FromDishka[ExportPlanInteractor],
) -> Response:
    """Download the current plan as .xlsx."""
    content = await interactor()
    return Response(
        content=content,
        media_type=XLSX_MEDIA_TYPE,
        headers={"Content-Disposition": 'attachment; filename="plan.xlsx"'},
    )
