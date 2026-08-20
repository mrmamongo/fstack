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


class PlanValidationError(AppError):
    code = "plan_validation"
    message = "Plan validation failed"
    status_code = 422


class ExcelImportError(AppError):
    code = "excel_import"
    message = "Excel import failed"
    status_code = 422


class ChatDisabledError(AppError):
    code = "chat_disabled"
    message = "Chat is not configured (missing API key)"
    status_code = 503
