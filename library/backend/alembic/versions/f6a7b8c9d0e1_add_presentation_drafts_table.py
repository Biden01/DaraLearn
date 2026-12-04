"""add_presentation_drafts_table

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-11-30 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f6a7b8c9d0e1'
down_revision: Union[str, Sequence[str], None] = 'e5f6a7b8c9d0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'presentation_drafts',
        sa.Column('presentation_id', sa.Integer(), sa.ForeignKey('presentations.id', ondelete='CASCADE'),
                  primary_key=True),
        sa.Column('template_id', sa.Integer(), sa.ForeignKey('presentation_templates.id', ondelete='SET NULL'),
                  nullable=True),
        sa.Column('subject', sa.String(200), nullable=True),
        sa.Column('grade', sa.String(50), nullable=True),
        sa.Column('data', sa.JSON(), nullable=False, server_default='{}'),
        sa.Column('source_path', sa.String(500), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    op.drop_table('presentation_drafts')
