"""Dishka providers for the database layer.

Engine and sessionmaker are APP-scoped; the session is REQUEST-scoped so a
fresh one is created per request and closed when the request ends.
"""

from collections.abc import AsyncIterable

from dishka import Provider, Scope, provide, provide_all
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import Config
from app.infra.database.gates.plan import PlanGateway


class DatabaseProvider(Provider):
    @provide(scope=Scope.APP)
    async def _get_engine(
        self, config: Config
    ) -> AsyncIterable[AsyncEngine]:
        engine = create_async_engine(
            config.database.url,
            echo=config.database.echo,
        )
        yield engine
        await engine.dispose()

    @provide(scope=Scope.APP)
    async def _get_sessionmaker(
        self, engine: AsyncEngine
    ) -> async_sessionmaker[AsyncSession]:
        return async_sessionmaker(
            engine,
            expire_on_commit=False,
        )

    @provide(scope=Scope.REQUEST)
    async def _get_session(
        self, session_factory: async_sessionmaker[AsyncSession]
    ) -> AsyncIterable[AsyncSession]:
        async with session_factory() as session:
            yield session

    _get_gateways = provide_all(
        PlanGateway,
        scope=Scope.REQUEST,
    )