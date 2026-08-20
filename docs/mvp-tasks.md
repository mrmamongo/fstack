# Бэклог задач MVP — fstack

Подготовка к загрузке в **beads** (`bd init` пока не выполнен — это делаешь ты, затем `bd create "..."` для каждой задачи). Каждая задача = одна завершимая единица работы, готовая к claim/close.

## Веха 1 — Проверка связки (done: скелет бэкенда)

- [x] Скелет бэкенда: FastAPI + dishka + SQLAlchemy (SQLite) + alembic + structlog — **сделано**
- [x] `GET /api/plan` с seed-данными, `/health` — **сделано** (проверено: uvicorn поднимается, 6 задач отдаются)
- [x] ruff + mypy + pytest + pre-commit hooks — **сделано**

## Веха 2 — Excel import/export

1. **bd: «Excel import: парсер листа в Plan»**
   - `backend/app/infra/excel/import_plan.py`: openpyxl читает `.xlsx` → список `Task` (маппинг колонок: ID, Task Name, Assignee, Start Date, End Date, Progress %, Status, Dependencies, Priority)
   - Нормализация: даты (ISO/YYYY-MM-DD), status/enum, dependencies → list[str], генерация ID если отсутствует
   - Тесты: fixture `.xlsx` → корректный Plan; плохой файл → понятная `AppError`

2. **bd: «Excel export: Plan → .xlsx»**
   - `backend/app/infra/excel/export_plan.py`: openpyxl → байтстрим `.xlsx` (те же колонки)
   - Тест: Plan → xlsx → import → roundtrip совпадает

3. **bd: «Эндпоинты /api/plan/import и /api/plan/export»**
   - `POST /api/plan/import` (multipart, DishkaRoute, `FromDishka[ImportPlanInteractor]`)
   - `GET /api/plan/export` (`Response` с `application/vnd.openxmlformats`, `Content-Disposition`)
   - Решение: import заменяет план или merge — **открытый вопрос от пользователя** (см. mvp-plan.md §9.5)

## Веха 3 — Чат-агент (массовое редактирование плана через NL)

4. **bd: «Tool-определения для агента (move_task, add_task, set_dependency, reassign, set_progress)»**
   - `backend/app/application/interactors/plan_edit.py`: интерактор примитивов редактирования Plan (transactional apply, валидация: отсутствующие задачи, циклические зависимости, даты start<=end)
   - Pydantic-схемы для каждого tool-call + применение по очереди + diff

5. **bd: «Chat endpoint: /api/chat (OpenRouter tool-calling)»**
   - `backend/app/infra/llm/openrouter.py`: клиент (httpx/OpenAI-compatible) с key из `.env` (`OPENROUTER_API_KEY`)
   - `POST /api/chat { message, plan }` → агент решает tool-calls → применяем → `{ plan, summary, changes[] }`
   - Модель: `deepseek-v4-pro-0813` (см. `.omo/omo.jsonc` — та же линейка)
   - Grace-модель: при отсутствии ключа — fallback-ответ без изменений? (открытый вопрос)

## Веха 4 — Модалка задачи

6. **bd: «Task modal: детали + инлайн-эдиты»**
   - Клик по задаче на Ганте → модалка (имя, ассайни, даты, прогресс, статус, зависимости, приоритет, заметки)
   - `PATCH /api/plan/tasks/{id}` (обновление полей) + `AddTaskInteractor`/`UpdateTaskInteractor`
   - Содержимое модалки — **открытое решение** (см. mvp-plan.md §9.3)

## Веха 5 — Фронтенд (твоя зона, но список для контекста)

7. **Гант-компонент** — библиотека: gantt-task-react vs frappe-gantt (открытый вопрос §9.1)
8. **Чат-панель** — useChat / TanStack AI, отправка message+plan, стриминг SSE (или ждать один ответ)
9. **Кнопка Excel upload** + инвалидация TanStack Query
10. **Кнопка экспорта** — скачивание файла из `/api/plan/export`
11. **Seeded fallback** — рендер без бэкенда (кэш) до загрузки API

## Инфраструктура

12. **Postgres через psycopg3** — когда понадобится (SQLite остаётся дефолтом MVP)
13. **Alembic для tasks + будущих таблиц** — уже есть (таблица tasks), новые сущности → autogenerate + commit
