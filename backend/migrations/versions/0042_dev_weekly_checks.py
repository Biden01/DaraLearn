"""Scrum: недельные цели и галочка «сделано» с проверкой сервером

Revision ID: 0042
Revises: 0041
"""
from alembic import op
import sqlalchemy as sa


revision = '0042'
down_revision = '0041'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('dev_tasks', sa.Column('week', sa.Date()))
    op.create_index('ix_dev_tasks_week', 'dev_tasks', ['week'])
    op.add_column('dev_tasks', sa.Column('check_state', sa.String(length=10), server_default='', nullable=False))
    op.add_column('dev_tasks', sa.Column('check_evidence', sa.Text(), server_default='', nullable=False))
    op.add_column('dev_tasks', sa.Column('check_note', sa.Text(), server_default='', nullable=False))
    op.add_column('dev_tasks', sa.Column('claimed_at', sa.DateTime(timezone=True)))
    op.add_column('dev_tasks', sa.Column('checked_at', sa.DateTime(timezone=True)))


def downgrade() -> None:
    for c in ('checked_at', 'claimed_at', 'check_note', 'check_evidence', 'check_state'):
        op.drop_column('dev_tasks', c)
    op.drop_index('ix_dev_tasks_week', table_name='dev_tasks')
    op.drop_column('dev_tasks', 'week')
