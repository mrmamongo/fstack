"""Typed application errors — the API contract for failures.

Definitions live in the application layer; the FastAPI exception handler
that serializes them is registered in ``app.bootstrap.fastapi``. Every error
leaves the API as ``{"error": {"code", "message", "detail"}}``.
"""


class AppError(Exception):
    code = "app_error"
    message = "Application error"
    status_code = 500

    def __init__(self, *, detail: dict | None = None) -> None:
        self.detail = detail
        super().__init__(self.message)


class TaskNotFoundError(AppError):
    code = "task_not_found"
    message = "Task not found"
    status_code = 404
