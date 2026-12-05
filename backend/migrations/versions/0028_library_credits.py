"""Тариф DaraUstaz: журнал кредитов ИИ, учёт бесплатных открытий, тип покупки у платежа

Revision ID: 0028
Revises: 0027
"""
from alembic import op
import sqlalchemy as sa


revision = '0028'
down_revision = '0027'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'credit_ledger',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('bucket', sa.String(10), nullable=False),
        sa.Column('delta', sa.Integer(), nullable=False),
        sa.Column('reason', sa.String(40), nullable=False),
        sa.Column('key', sa.String(120), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint('user_id', 'key'),
        schema='library')
    op.create_index('ix_credit_ledger_user_id', 'credit_ledger', ['user_id'], schema='library')
    op.create_table(
        'material_views',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(10), nullable=False),
        sa.Column('ref', sa.Integer(), nullable=False),
        sa.Column('month', sa.Date(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint('user_id', 'kind', 'ref', 'month'),
        schema='library')
    op.create_index('ix_material_views_user_id', 'material_views', ['user_id'], schema='library')
    op.add_column('payments', sa.Column('product', sa.String(30), nullable=False, server_default='subscription'),
                  schema='library')


def downgrade() -> None:
    op.drop_column('payments', 'product', schema='library')
    op.drop_table('material_views', schema='library')
    op.drop_table('credit_ledger', schema='library')
