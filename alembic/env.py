from logging.config import fileConfig
import sys
from pathlib import Path

from sqlalchemy import engine_from_config
from sqlalchemy import pool

from alembic import context

# Add src to path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

# Import settings and Base
from src.core.config import settings
from src.db.base import Base

# Import all models to register them with Base.metadata
from src.models import (
    User,
    VerificationCode,
    Subject,
    InstitutionType,
    Template,
    Window,
    Subscribe,
    PageAccess,
    Card,
    CardTopic,
    Test,
    Question,
    Answer,
    QMJ,
    QMJFile,
    Presentation,
    PresentationSource,
    PresentationStatus,
    PresentationSession,
    PresentationTemplate,
    PresentationDraft,
)

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Set the database URL from settings (use sync URL for Alembic)
config.set_main_option("sqlalchemy.url", settings.SYNC_DATABASE_URL)

# Interpret the config file for Python logging.
# This line sets up loggers basically.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# add your model's MetaData object here
# for 'autogenerate' support
target_metadata = Base.metadata

# DaraUstaz: таблицы библиотеки живут в схеме library общей базы платформы.
# users — это public.users DaraLearn: его миграции ведёт DaraLearn, сюда он не попадает.
VERSION_SCHEMA = "library"
FOREIGN_TABLES = {"users"}


def include_object(obj, name, type_, reflected, compare_to):
    if type_ == "table":
        if name in FOREIGN_TABLES:
            return False
        # Таблица есть в базе, но не в моделях библиотеки: это таблицы DaraLearn (видны через
        # search_path) или архивы (_users_legacy, *_backup_*). Автогенерация не должна их удалять.
        if reflected and compare_to is None:
            return False
    if type_ in ("index", "unique_constraint", "foreign_key_constraint", "column") \
            and getattr(getattr(obj, "table", None), "name", None) in FOREIGN_TABLES:
        return False
    return True


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL
    and not an Engine, though an Engine is acceptable
    here as well.  By skipping the Engine creation
    we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.

    """
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object,
        version_table_schema=VERSION_SCHEMA,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine
    and associate a connection with the context.

    """
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            include_object=include_object,
            version_table_schema=VERSION_SCHEMA,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
