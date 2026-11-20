"""Слияние с Ustaz: у пользователей появляются ИИН, телефон, ссылка на старый id и согласие с условиями

Revision ID: 0020
Revises: 0019
"""
from alembic import op
import sqlalchemy as sa


revision = '0020'
down_revision = '0019'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column('users', 'password_hash', type_=sa.String(255), existing_nullable=False)
    op.add_column('users', sa.Column('phone', sa.String(15), nullable=True))
    op.add_column('users', sa.Column('iin', sa.String(12), nullable=True))
    op.add_column('users', sa.Column('ustaz_id', sa.Integer(), nullable=True))
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('terms_version', sa.String(20), nullable=True))
    op.create_index(op.f('ix_users_phone'), 'users', ['phone'], unique=True)
    op.create_index(op.f('ix_users_iin'), 'users', ['iin'], unique=True)
    op.create_unique_constraint('uq_users_ustaz_id', 'users', ['ustaz_id'])


def downgrade() -> None:
    op.drop_constraint('uq_users_ustaz_id', 'users', type_='unique')
    op.drop_index(op.f('ix_users_iin'), table_name='users')
    op.drop_index(op.f('ix_users_phone'), table_name='users')
    for col in ('terms_version', 'terms_accepted_at', 'ustaz_id', 'iin', 'phone'):
        op.drop_column('users', col)
    op.alter_column('users', 'password_hash', type_=sa.String(100), existing_nullable=False)
