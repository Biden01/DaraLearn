"""Библиотека DaraUstaz переезжает в бэкенд платформы: схема library становится частью миграций платформы

На проде таблицы library.* уже созданы alembic'ом библиотеки — тогда миграция ничего не делает.
На пустой базе (тесты, CI, новый стенд) создаёт схему по снимку library_schema_v1.sql.

Revision ID: 0026
Revises: 0025
"""
from pathlib import Path

from alembic import op
import sqlalchemy as sa


revision = '0026'
down_revision = '0025'
branch_labels = None
depends_on = None

SNAPSHOT = Path(__file__).resolve().parent.parent / "library_schema_v1.sql"


def upgrade() -> None:
    bind = op.get_bind()
    if sa.inspect(bind).has_table("cards", schema="library"):
        return
    for stmt in SNAPSHOT.read_text(encoding="utf-8").split(";"):
        sql = "\n".join(l for l in stmt.splitlines() if not l.strip().startswith("--")).strip()
        if sql:
            bind.exec_driver_sql(sql)


def downgrade() -> None:
    # Таблицы библиотеки с данными учителей не удаляем откатом.
    pass
