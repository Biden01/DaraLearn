"""Расход ИИ библиотеки DaraUstaz: каждый вызов с токенами (виден в админке рядом с AI Tutor)

Revision ID: 0029
Revises: 0028
"""
from alembic import op
import sqlalchemy as sa


revision = '0029'
down_revision = '0028'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'ai_usage',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('feature', sa.String(30), nullable=False),
        sa.Column('model', sa.String(60), nullable=False),
        sa.Column('input_tokens', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('output_tokens', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('ok', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        schema='library')
    op.create_index('ix_ai_usage_user_id', 'ai_usage', ['user_id'], schema='library')
    op.create_index('ix_ai_usage_created_at', 'ai_usage', ['created_at'], schema='library')


def downgrade() -> None:
    op.drop_table('ai_usage', schema='library')
