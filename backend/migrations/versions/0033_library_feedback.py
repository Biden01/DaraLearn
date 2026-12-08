"""Пікірлер учителей DaraUstaz (окошко отзыва и раздел «Пікірлер» в админке)

Revision ID: 0033
Revises: 0032
"""
from alembic import op
import sqlalchemy as sa


revision = '0033'
down_revision = '0032'
branch_labels = None
depends_on = None

TZ = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        'feedback',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='CASCADE')),
        sa.Column('rating', sa.Integer()),
        sa.Column('text', sa.Text()),
        sa.Column('page', sa.String(200)),
        sa.Column('feature', sa.String(60)),
        sa.Column('source', sa.String(10), nullable=False, server_default='popup'),
        sa.Column('status', sa.String(10), nullable=False, server_default='new'),
        sa.Column('admin_note', sa.Text()),
        sa.Column('created_at', TZ, nullable=False, server_default=sa.func.now()),
        schema='library')
    op.create_index('ix_feedback_user_id', 'feedback', ['user_id'], schema='library')
    op.create_index('ix_feedback_status', 'feedback', ['status'], schema='library')
    op.create_index('ix_feedback_created_at', 'feedback', ['created_at'], schema='library')


def downgrade() -> None:
    op.drop_table('feedback', schema='library')
