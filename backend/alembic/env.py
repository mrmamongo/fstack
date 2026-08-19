"""Alembic environment — async-ready.

URL is sourced from ``settings.toml`` (single source of truth via
``app.config``), not hardcoded in alembic.ini. SQLite's async driver
(aiosqlite) is swapped for the sync one here — migrations don't need async,
and the psycopg3 URL (postgresql+psycopg) already supports both.
"""

from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context
from app.config import get_config
from app.infra.database import models  # noqa: F401 — populate metadata
from app.infra.database.base import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

app_config = get_config()
# sqlite+aiosqlite → sqlite for sync migration engine
url = app_config.database.url.replace("+aiosqlite", "")
config.set_main_option("sqlalchemy.url", url)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection, target_metadata=target_metadata
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()