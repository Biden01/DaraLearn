"""Как прошла проверка Tutor (этапы 7–9): время и уходы со страницы — для учителя

Revision ID: 0023
Revises: 0022
"""
from alembic import op
import sqlalchemy as sa


revision = '0023'
down_revision = '0022'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('tutor_sessions', sa.Column('check_integrity', sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column('tutor_sessions', 'check_integrity')
