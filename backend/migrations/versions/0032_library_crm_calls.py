"""Обзвон учителей: состояние контакта и журнал звонков

Revision ID: 0032
Revises: 0031
"""
from alembic import op
import sqlalchemy as sa


revision = '0032'
down_revision = '0031'
branch_labels = None
depends_on = None

TZ = sa.DateTime(timezone=True)
U = 'public.users.id'


def upgrade() -> None:
    op.create_table(
        'crm_leads',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey(U, ondelete='CASCADE'), primary_key=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='new'),
        sa.Column('next_call_at', TZ),
        sa.Column('last_call_at', TZ),
        sa.Column('calls', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('note', sa.Text()),
        sa.Column('manager_id', sa.Integer(), sa.ForeignKey(U, ondelete='SET NULL')),
        sa.Column('locked_by', sa.Integer(), sa.ForeignKey(U, ondelete='SET NULL')),
        sa.Column('locked_until', TZ),
        schema='library')
    op.create_index('ix_crm_leads_status', 'crm_leads', ['status'], schema='library')
    op.create_index('ix_crm_leads_next_call_at', 'crm_leads', ['next_call_at'], schema='library')
    op.create_table(
        'crm_calls',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey(U, ondelete='CASCADE'), nullable=False),
        sa.Column('manager_id', sa.Integer(), sa.ForeignKey(U, ondelete='SET NULL')),
        sa.Column('outcome', sa.String(20), nullable=False),
        sa.Column('note', sa.Text()),
        sa.Column('callback_at', TZ),
        sa.Column('created_at', TZ, nullable=False, server_default=sa.func.now()),
        schema='library')
    op.create_index('ix_crm_calls_user_id', 'crm_calls', ['user_id'], schema='library')
    op.create_index('ix_crm_calls_manager_id', 'crm_calls', ['manager_id'], schema='library')
    op.create_index('ix_crm_calls_created_at', 'crm_calls', ['created_at'], schema='library')


def downgrade() -> None:
    op.drop_table('crm_calls', schema='library')
    op.drop_table('crm_leads', schema='library')
