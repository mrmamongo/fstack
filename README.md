# fstack

MVP интерактивного инструмента планирования проектов: интерактивная **диаграмма Ганта** с **чатом** на естественном языке (агент правит план через MCP-инструменты, стримит живьём по AG-UI SSE), импорт/экспорт Excel и модалки с деталями задач.

## Возможности (v0)

- **Диаграмма Ганта** с засеянными тестовыми данными при загрузке; загрузка собственного списка задач из **Excel**
- **Чат-панель** — редактирование плана на естественном языке (переносить задачи, менять зависимости, добавлять задачи, переназначать исполнителей); агент pydantic-ai применяет каждый tool-call немедленно, и диаграмма перерисовывается живьём (AG-UI SSE). Мульти-чат с табами, история в localStorage
- **Модалка задачи** — клик по задаче открывает детали с инлайн-правками (имя, ассайни, даты, прогресс, статус, зависимости, приоритет, заметки)
- **Экспорт Excel** — скачивание текущего плана как `.xlsx`

## Структура

```
fstack/
├── AGENTS.md       # правила проекта для AI-агентов
├── .beads/         # хранилище задач + ADR (beads)
├── docs/adr/       # Architecture Decision Records
├── backend/        # FastAPI + pydantic v2 + uv + Dishka + SQLAlchemy (SQLite → Postgres)
│   ├── app/        # application/interactors, infra/database, presentation/fastapi + fastmcp
│   ├── alembic/    # миграции (схемой владеет alembic, НЕ create_all)
│   └── configs/    # jinja2-шаблоны промптов (chat_agent.j2)
├── frontend/       # React + TanStack Start (Vite + Nitro), ReUI Gantt, TanStack AI
├── docker-compose.yml  # локальный стек: backend :8000 + frontend :3000 (podman/docker)
├── infra/          # прод-деплой: traefik + backend + frontend + dozzle (compose)
└── .env.example    # OPENROUTER_API_KEY и т.п.
```

## Архитектура

- **Фронтенд**: React + TanStack Start; **ReUI Gantt** (shadcn, copy-and-own); клиент **TanStack AI** (`useChat` + `fetchServerSentEvents`).
- **Бэкенд**: FastAPI + Dishka (REQUEST-скоуп DI) + SQLAlchemy async (SQLite через Alembic). Интеракторы = один файл на действие, коммит внутри.
- **MCP**: FastMCP-сервер, встроенный в бэкенд на `/mcp/` (инструменты правки плана; каждый tool-call = свежий REQUEST-скоуп, проверено).
- **Чат**: агент pydantic-ai (OpenRouter) поверх `MCPToolset(in-process FastMCP)`; `POST /api/chat` = официальный `AGUIAdapter` (AG-UI SSE). Системный промпт — jinja2-шаблон (`configs/prompts/chat_agent.j2`). Grace-режим: `GET /api/chat` → `{"enabled": bool}`; без ключа панель скрыта.
- **История чатов**: бэкенд stateless; на фронте — мульти-чат с табами в localStorage.

Полное обоснование: `docs/adr/0001`–`0005`, `docs/mvp-plan.md`. Открытые вопросы и отложенная работа: **[`docs/tbd.md`](docs/tbd.md)**.

## Запуск

```bash
# API (backend/)
uv run alembic upgrade head                    # применить миграции (первый старт)
uv run uvicorn app.main:app --reload --port 8000

# Web (frontend/)
npm install
npm run dev        # http://localhost:3000
```

### Docker / Podman (локальный стек)

Весь стек (бэкенд + фронтенд) поднимается compose — используй `docker` или `podman`:

```bash
# docker
docker compose up --build      # backend :8000, frontend :3000
# или podman
podman compose up --build
```

`docker-compose.yml` — локальный девелоперский стек. Продакшен-деплой — см. ниже «Деплой на сервер».

## Деплой на сервер (прод)

Стек: **traefik** (reverse-proxy + TLS через Let's Encrypt) + **backend** + **frontend** + **dozzle** (веб-UI логов). Конфигурация — `infra/docker-compose.yml`, домен задаётся одной переменной.

### 0. Требования к серверу

- Linux VM с публичным IP, открытые порты **80/443**
- Docker Engine + compose-плагин (инструкция: docs.docker.com/engine/install)
- Домен (или поддомен) с **A-записью** на IP сервера; для логов — `logs.<домен>` тоже указывает туда же (wildcard `*.<домен>` или отдельная A/CNAME)
- Код приложения на сервере: `git clone` репозитория (или rsync)

### 1. Конфигурируем окружение

```bash
cd fstack/infra
cp .env.example .env
```

Заполни `.env`:

| Переменная | Что | Пример |
|---|---|---|
| `FSTACK_DOMAIN` | публичный домен приложения | `fstack.example.ru` |
| `LETSENCRYPT_EMAIL` | почта для TLS-сертификата | `you@example.ru` |
| `OPENROUTER_API_KEY` | ключ OpenRouter; пусто → чат скрыт (grace-режим) | `sk-or-...` |
| `OPENROUTER_MODEL` | модель чат-агента (префикс `openrouter/<vendor>/<model>` для OpenRouter) | `openrouter/deepseek/deepseek-v4-pro-0813` |
| `OPENROUTER_BASE_URL` | базовый URL OpenRouter-совместимого API (напр. aitunnel-гейт) | `https://openrouter.ai/api/v1` |
| `DOZZLE_BASIC_AUTH` | basic-auth для логов: `htpasswd -nB admin` | `admin:$2y$...` |

### 2. Поднимаем стек

```bash
cd fstack/            # корень репо — compose строит образы из backend/ и frontend/
docker compose -f infra/docker-compose.yml --project-name fstack up -d --build
```

При первом старте traefik выпустит сертификат (http-challenge) — до минуты.

### 3. Проверяем

```bash
docker compose -f infra/docker-compose.yml ps          # все Up
curl -s https://$FSTACK_DOMAIN/api/plan | head -c 200  # JSON плана
open https://$FSTACK_DOMAIN                            # приложение
open https://logs.$FSTACK_DOMAIN                       # логи (admin + пароль)
```

Роутинг: `https://<домен>/api/*` и `/mcp/*` → backend, всё остальное → frontend, `https://logs.<домен>` → dozzle. HTTP→HTTPS редирект автоматом.

### 4. Обновление версии

```bash
cd fstack && git pull
docker compose -f infra/docker-compose.yml --project-name fstack up -d --build
```

Данные плана живут в volume `fstack_data` (SQLite) — переживают пересборку. TLS-сертификаты — в volume `letsencrypt`.

### 5. Локальный прогон прода (без сервера, self-check)

```bash
cd fstack/infra && cp .env.example .env
# FSTACK_DOMAIN=localhost, LETSENCRYPT_EMAIL любая (сертификат не issue'ится без 80 порта — для локального прогона закомментируй websecure-лейблы или используй dev-стек)
docker compose -f docker-compose.yml up -d --build     # дев-стек из корня
```

Продвинутый путь (k3s + Flux GitOps, наблюдаемость) — в [`docs/roadmap-to-production.md`](docs/roadmap-to-production.md) и `docs/tbd.md`.

## Как использовались AI-ассистенты

Проект разрабатывался с AI-агентами на каждом этапе — от архитектуры до релизной обвязки. Коротко, по фактам.

### Инструменты

- **Orchestrator-агент (Sisyphus, opencode + oh-my-openagent)** — планирование, декомпозиция, делегирование и контроль. Не писал код в одиночку: разбивал задачи на единицы, запускал специализированных субагентов, а результат всегда проверял живым прогоном.
- **Специализированные субагенты** — `explore`/`librarian` (поиск по кодовой базе и внешним источникам), `oracle` (консультации по архитектуре). Часть делегирования резалась политикой безопасности окружения — тогда работа выполнялась напрямую, это часть процесса.
- **Планирование через ADR** — каждое крупное решение фиксировалось в `docs/adr/` ДО написания кода: моноструктура (0001), слои бэкенда (0002), фронтенд-решения (0003), MCP/стриминг/Excel (0004), app-shell (0005). Это убрало «угадывание на лету»: сперва решение, потом код.
- **Трекинг через beads (bd)** — вместо markdown-TODO вся работа велась бусинами: claim/close, зависимости, осознанные defer. В `bd ready` видно, что закрыто, а что отложено с обоснованием (иерархия, seeded-fallback).

### AI внутри продукта

- **Чат-агент** (`pydantic-ai` + встроенный **FastMCP**) — не демо-болтовня: агент правит реальный план инструментами (`move_task`, `reassign`, `set_dependency`, `set_progress`…), валидирует правки на бэкенде и **стримит каждую правку в гант живьём** (AG-UI SSE). Требование ТЗ «изменения отражаются мгновенно» закрыто именно так.
- **Правки агента идут через MCP**, а не свободным текстом — один и тот же сервер используется и внешними MCP-клиентами (`/mcp/`).

### Верификация

- **Живая проверка UI через headless-браузер (CDP/Playwright)** — не «вроде работает», а замеры: драг сплиттера чат-панели, drag-create задачи, персист в localStorage, движение бара ганта после tool-call агента. Плюс стандартные гейты: `pytest`, `ruff`, `mypy`, `tsc`, `biome`.

## Git / pre-commit

Всё идёт через git; pre-commit-хуки запускаются на каждом коммите (ruff, mypy, скан секретов, стиль):

```bash
uv run --project backend pre-commit install   # один раз после клона
uv run --project backend pre-commit run --all-files   # ручной запуск / после коммита
```

## Статус

В разработке — решения см. в `AGENTS.md` и `docs/adr/`, список задач в `.beads/`.

- Открытые вопросы и отложенная работа: **[`docs/tbd.md`](docs/tbd.md)**
- Роадмап продакшена: **[`docs/roadmap-to-production.md`](docs/roadmap-to-production.md)**
- Пример Excel для тестирования: **`examples/sample-plan.xlsx`**
- Демо-GIF: **`docs/demo.gif`** (запланировано, см. бусину `fstack-vxf`)
