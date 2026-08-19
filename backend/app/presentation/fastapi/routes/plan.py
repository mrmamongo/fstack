"""Thin HTTP layer — parse request, call interactor, return schema."""

from dishka import FromDishka
from dishka.integrations.fastapi import DishkaRoute
from fastapi import APIRouter

from app.application.interactors.get_plan import GetPlanInteractor
from app.application.schemas import Plan

ROUTER = APIRouter(route_class=DishkaRoute)


@ROUTER.get("/plan")
async def get_plan(
    interactor: FromDishka[GetPlanInteractor],
) -> Plan:
    return await interactor()
