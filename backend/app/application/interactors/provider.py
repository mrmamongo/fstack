"""Dishka provider wiring for interactors."""

from dishka import Provider, Scope, provide_all

from app.application.interactors.add_task import AddTaskInteractor
from app.application.interactors.export_plan import ExportPlanInteractor
from app.application.interactors.get_plan import GetPlanInteractor
from app.application.interactors.import_plan import ImportPlanInteractor
from app.application.interactors.move_task import MoveTaskInteractor
from app.application.interactors.reassign import ReassignInteractor
from app.application.interactors.remove_task import RemoveTaskInteractor
from app.application.interactors.set_dependency import SetDependencyInteractor
from app.application.interactors.set_progress import SetProgressInteractor
from app.application.interactors.update_task import UpdateTaskInteractor


class InteractorProvider(Provider):
    _interactors = provide_all(
        GetPlanInteractor,
        MoveTaskInteractor,
        AddTaskInteractor,
        RemoveTaskInteractor,
        SetDependencyInteractor,
        ReassignInteractor,
        SetProgressInteractor,
        ImportPlanInteractor,
        ExportPlanInteractor,
        RemoveTaskInteractor,
        UpdateTaskInteractor,
        scope=Scope.REQUEST,
    )
