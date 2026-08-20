"""Typed application configuration.

dynaconf loads ``settings.toml`` (envvar prefix ``FSTACK``); typed pydantic
section models are the single source of truth for consumers.
"""

from functools import lru_cache

from dynaconf import Dynaconf
from pydantic import BaseModel


class ApiConfig(BaseModel):
    host: str = "0.0.0.0"
    port: int = 8000
    debug: bool = False
    project_name: str = "fstack"
    allow_origins: list[str] = []


class DatabaseConfig(BaseModel):
    url: str = "sqlite+aiosqlite:///./fstack.db"
    echo: bool = False


class LoggingConfig(BaseModel):
    level: str = "INFO"
    human_readable: bool = True


class OpenRouterConfig(BaseModel):
    api_key: str | None = None
    model: str = "openrouter/deepseek/deepseek-v4-pro-0813"
    base_url: str = "https://openrouter.ai/api/v1"


class ChatConfig(BaseModel):
    system_prompt_template: str = "configs/prompts/chat_agent.j2"


class Config(BaseModel):
    api: ApiConfig
    database: DatabaseConfig
    logging: LoggingConfig
    openrouter: OpenRouterConfig
    chat: ChatConfig


@lru_cache
def get_config() -> Config:
    """Load settings.toml via dynaconf and type it into pydantic models."""
    raw = Dynaconf(
        settings_files=["settings.toml"],
        envvar_prefix="FSTACK",
    )
    return Config(
        api=ApiConfig(**dict(raw.api)),
        database=DatabaseConfig(**dict(raw.database)),
        logging=LoggingConfig(**dict(raw.logging)),
        openrouter=OpenRouterConfig(**dict(raw.openrouter)),
        chat=ChatConfig(**dict(raw.chat)),
    )
