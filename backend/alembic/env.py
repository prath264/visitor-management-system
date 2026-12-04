from logging.config import fileConfig

from sqlalchemy import create_engine

from alembic import context
from app.core.config import get_settings
from app.core.db import Base
from app.modules.audit import models as _audit  # noqa: F401  (register tables)
from app.modules.directory import models as _directory  # noqa: F401
from app.modules.locations import models as _locations  # noqa: F401
from app.modules.notifications import models as _notifications  # noqa: F401
from app.modules.visitor import models as _visitor  # noqa: F401
from app.modules.visits import models as _visits  # noqa: F401

config = context.config
if config.config_file_name:
    # Keep the app's own loggers working when migrations run in-process (e.g. the test suite).
    fileConfig(config.config_file_name, disable_existing_loggers=False)

target_metadata = Base.metadata


def _url() -> str:
    return config.attributes.get("database_url") or get_settings().database_url


def run_migrations_offline() -> None:
    context.configure(url=_url(), target_metadata=target_metadata, literal_binds=True, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_url())
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
