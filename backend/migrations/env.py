from alembic import context

from app import models  # noqa: F401  регистрирует все таблицы
from app.models import alembic_include_object
from app.core.db import Base, engine

target_metadata = Base.metadata


def run_migrations_online() -> None:
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, compare_type=True,
                          include_object=alembic_include_object)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
