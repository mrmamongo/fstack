"""Dishka container composition — mirrors reference bootstrap/di.py."""

from dishka import AsyncContainer, make_async_container
from dishka.integrations.fastapi import FastapiProvider

from app.application.interactors.provider import InteractorProvider
from app.config import Config
from app.infra.database.provider import DatabaseProvider


def create_container(config: Config) -> AsyncContainer:
    return make_async_container(
        FastapiProvider(),
        DatabaseProvider(),
        InteractorProvider(),
        context={Config: config},
    )
