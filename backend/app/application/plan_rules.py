"""Plan validation rules — pure functions."""

from datetime import date

from app.application.errors import PlanValidationError


def validate_dates(start: date, end: date) -> None:
    if end < start:
        raise PlanValidationError(
            detail={"reason": "end before start", "start": str(start), "end": str(end)}
        )


def validate_progress(progress: int) -> None:
    if not 0 <= progress <= 100:
        raise PlanValidationError(detail={"reason": "progress out of range", "progress": progress})
