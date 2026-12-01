"""Слияние с Ustaz: у пользователей появляются ИИН, телефон, ссылка на старый id и согласие с условиями

Revision ID: 0025
Revises: 0024
"""
from alembic import op
import sqlalchemy as sa


revision = '0025'
down_revision = '0024'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column('users', 'password_hash', type_=sa.String(255), existing_nullable=False)
    op.add_column('users', sa.Column('phone', sa.String(15), nullable=True))
    op.add_column('users', sa.Column('iin', sa.String(12), nullable=True))
    op.add_column('users', sa.Column('ustaz_id', sa.Integer(), nullable=True))
    op.add_column('users', sa.Column('terms_accepted_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('users', sa.Column('terms_version', sa.String(20), nullable=True))
    op.add_column('users', sa.Column('terms_accepted_ip', sa.String(45), nullable=True))
    # Модератор библиотеки DaraUstaz (CRM Ustaz) — отдельно от роли admin
    op.add_column('users', sa.Column('library_admin', sa.Boolean(), nullable=False, server_default=sa.false()))
    # Сервис библиотеки и скрипты пишут в users мимо ORM — нужны умолчания на стороне БД
    op.alter_column('users', 'role', server_default='student')
    op.alter_column('users', 'lang', server_default='kk')
    op.alter_column('users', 'grade', server_default='8')
    op.alter_column('users', 'weekly_goal', server_default='30')
    op.create_index(op.f('ix_users_phone'), 'users', ['phone'], unique=True)
    op.create_index(op.f('ix_users_iin'), 'users', ['iin'], unique=True)
    op.create_unique_constraint('uq_users_ustaz_id', 'users', ['ustaz_id'])


def downgrade() -> None:
    op.drop_constraint('uq_users_ustaz_id', 'users', type_='unique')
    op.drop_index(op.f('ix_users_iin'), table_name='users')
    op.drop_index(op.f('ix_users_phone'), table_name='users')
    for col in ('role', 'lang', 'grade', 'weekly_goal'):
        op.alter_column('users', col, server_default=None)
    for col in ('library_admin', 'terms_accepted_ip', 'terms_version', 'terms_accepted_at', 'ustaz_id', 'iin', 'phone'):
        op.drop_column('users', col)
    op.alter_column('users', 'password_hash', type_=sa.String(100), existing_nullable=False)
