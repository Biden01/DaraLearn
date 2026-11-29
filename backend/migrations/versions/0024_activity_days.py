"""Время ученика на сайте по дням (для таблицы учителя)

Revision ID: 0024
Revises: 0023
"""
from alembic import op
import sqlalchemy as sa


revision = '0024'
down_revision = '0023'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'activity_days',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('seconds', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('last_ping_at', sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint('user_id', 'day'),
    )
    op.create_index('ix_activity_days_user_id', 'activity_days', ['user_id'])
    op.create_index('ix_activity_days_day', 'activity_days', ['day'])


def downgrade() -> None:
    op.drop_table('activity_days')
