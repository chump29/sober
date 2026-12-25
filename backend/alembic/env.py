"""Alembic environment"""

# pylint: disable=no-member

from asyncio import run as asyncio_run
from logging.config import fileConfig
from typing import TYPE_CHECKING

from alembic import context
from db import DATABASE_URL, ENGINE, _DBModel

if TYPE_CHECKING:
    from sqlalchemy.engine import Connection

config = context.config
config.set_main_option("sqlalchemy.url", DATABASE_URL)

if config.config_file_name is not None:
    fileConfig(
        config.config_file_name,
        disable_existing_loggers=False,
    )

target_metadata = _DBModel.metadata


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    context.configure(
        dialect_opts={"paramstyle": "named"},
        literal_binds=True,
        render_as_batch=True,
        target_metadata=target_metadata,
        transactional_ddl=True,
        url=DATABASE_URL,
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Configure context and execute migrations against an active connection."""
    context.configure(
        connection=connection,
        render_as_batch=True,
        target_metadata=target_metadata,
        transactional_ddl=True,
    )
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Run migrations using the application's configured async engine."""
    try:
        async with ENGINE.begin() as connection:
            await connection.run_sync(do_run_migrations)
    finally:
        await ENGINE.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    if (connection := config.attributes.get("connection")) is not None:
        do_run_migrations(connection)
    else:
        asyncio_run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
