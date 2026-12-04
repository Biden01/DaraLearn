"""add_presentation_sessions_table

Revision ID: d4e5f6a7b8c9
Revises: c7d8e9f0a1b2
Create Date: 2026-11-28 03:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, Sequence[str], None] = 'c7d8e9f0a1b2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'presentation_sessions',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('presentation_id', sa.Integer(), sa.ForeignKey('presentations.id', ondelete='CASCADE'), nullable=False),
        sa.Column('owner_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('show_code', sa.String(40), nullable=False),
        sa.Column('pairing_token', sa.String(64), nullable=False),
        sa.Column('controller_key_hashes', sa.JSON(), nullable=False, server_default='[]'),
        sa.Column('current_slide', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('ended_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_presentation_sessions_presentation_id', 'presentation_sessions', ['presentation_id'])
    op.create_index('ix_presentation_sessions_owner_id', 'presentation_sessions', ['owner_id'])
    op.create_index('ix_presentation_sessions_show_code', 'presentation_sessions', ['show_code'], unique=True)


def downgrade() -> None:
    op.drop_table('presentation_sessions')
