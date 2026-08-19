"""Dishka provider wiring for interactors."""

from dishka import Provider, Scope, provide_all

from app.application.interactors.get_plan import GetPlanInteractor


class InteractorProvider(Provider):
    _get_interactors = provide_all(
        GetPlanInteractor,
        scope=Scope.REQUEST,
    )
