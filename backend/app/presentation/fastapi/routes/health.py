"""Health/liveness endpoint — no dependencies, always available."""

from fastapi import APIRouter
from pydantic import BaseModel

ROUTER = APIRouter()


class HealthResponse(BaseModel):
    status: str = "ok"


@ROUTER.get("/health")
async def health() -> HealthResponse:
    return HealthResponse()
