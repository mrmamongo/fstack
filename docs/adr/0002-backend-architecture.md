# ADR-0002: Архитектура бэкенда — слои, DI на Dishka, SQLite→Postgres

- **Статус**: Принят
- **Дата**: 2026-08-19

## Контекст

Бэкенд следует подходу: гексагональная слоистость, DI на Dishka, тонкие FastAPI-роутеры, инфраструктура за гейтвеями, structlog, конфигурация dynaconf. Референс — монолит на 1100+ файлов (NATS, Qdrant, S3, TaskIQ, auth). fstack — MVP: сохраняем *дисциплину*, но режем церемонии, улучшаем постепенно.

## Решение

### Слои

```
app/
├── main.py               # create_asgi_app() + композиция dishka-контейнера
├── config.py             # dynaconf → pydantic-модели (типизированные секции)
├── errors.py             # типизированные ошибки приложения + единый формат ошибок (один файл)
├── bootstrap/            # di.py, fastapi.py (настройка), logging.py (structlog)
├── application/
│   ├── schemas.py        # pydantic-модели (Task, Plan, енумы) — БЕЗ отдельного domain-слоя
│   └── interactors/      # бизнес-логика (переименовано из "usecases")
├── infra/
│   ├── database/         # SQLAlchemy-модели, engine/провайдер сессий, гейты
│   └── ...
└── presentation/
    └── fastapi/
        └── routes/       # тонкие роутеры (DishkaRoute)
```

### Конкретные решения

| Аспект | Выбор | Обоснование |
|---|---|---|
| DI | **Dishka (обязательно)** | Ядро референса. Не FastAPI `Depends` — единый контейнер, инъекция через `FromDishka`, жизненный цикл async-ресурсов масштабируется на Postgres/LLM-инфраструктуру. |
| Бизнес-логика | Вызываемые классы `@dataclass(slots=True)` с именем **Interactors** (не "usecases") | Тот же паттерн, что в референсе; переименовано по предпочтению команды. |
| Domain-слой | **Убран** | В референсе разделены entity ↔ ORM ↔ wire (нужны и SQLAlchemy, и pydantic). В MVP pydantic-модели из `application/schemas.py` служат и доменом, и контрактом API. |
| Конфигурация | **dynaconf + pydantic-модели** (НЕ pydantic-settings) | `settings.toml` загружает dynaconf, типизируется в pydantic-модели по секциям. |
| БД | **SQLAlchemy (async) на SQLite** сейчас; **psycopg3** в зависимостях для Postgres позже | SQLite для MVP без настройки; psycopg3 (async) — целевой прод-драйвер. Паттерн гейтвея позволяет подменить Postgres, не трогая интеракторы. |
| Ошибки | Единый `errors.py`, формат `{"error": {code, message, detail}}` | Один обработчик, несколько типизированных исключений. Таксономии пока нет. |
| Логирование | structlog, consumer-routed | Дёшево, совпадает с референсом. |
| Трейсинг | **Отложен** | Никакого OTel/OpenTelemetry в MVP. |
| Миграции | Для MVP — `Base.metadata.create_all` + seed | Alembic — отложено до перехода на Postgres. |

### Путь запроса / интерактор

```
GET /api/plan
  → presentation/fastapi/routes/plan.py   (FromDishka[GetPlanInteractor])
  → application/interactors/get_plan.py    (@dataclass(slots=True), __call__)
  → infra/database/gates/plan.py           (PlanGateway, AsyncSession)
```

## Последствия

- Контейнер Dishka компонуется в `bootstrap/di.py`, провайдеры разделены по зонам ответственности (DatabaseProvider, InteractorProvider...) — как в референсе, но ~4 провайдера вместо 12.
- Интеракторы остаются тонкими и тестируемыми: dataclass с инъекцией гейтвеев/сессии, без привязки к фреймворку.
- SQLite сейчас / Postgres позже означает, что гейтвей в духе `PlanStore` должен жить за сессией — уже обеспечено async-сессией SQLAlchemy.
- Добавлен `tests/` по конфигурации pytest референса: `asyncio_mode=auto`, аналог `pythonpath=["src"]`, маркеры для интеграционных тестов.

## Рассмотренные альтернативы

- **FastAPI `Depends` вместо Dishka** — отвергнуто. Dishka — обязательный стержневой компонент для паритета с референсом и будущего жизненного цикла async-ресурсов.
- **pydantic-settings** — отвергнуто в пользу dynaconf + pydantic-моделей (паритет с референсом, слоёные TOML-окружения).
- **Сохранение слоя `domain/`** — отвергнуто для MVP; разделения ORM↔entity↔wire пока не требуется. Вернуть только когда бизнес-инварианты разойдутся с wire-контрактом.
- **Postgres с первого дня** — отвергнуто; SQLite убирает трение локальной настройки для MVP демо-уровня.
