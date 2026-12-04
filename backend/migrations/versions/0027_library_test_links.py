"""Ссылки на тесты библиотеки: кто выдал ссылку и по какой ссылке пришёл результат

Revision ID: 0027
Revises: 0026
"""
from alembic import op
import sqlalchemy as sa


revision = '0027'
down_revision = '0026'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('test_links', sa.Column('owner_id', sa.Integer(), nullable=True), schema='library')
    op.create_foreign_key('fk_test_links_owner', 'test_links', 'users', ['owner_id'], ['id'],
                          source_schema='library', referent_schema='public', ondelete='CASCADE')
    op.create_index('ix_test_links_owner_id', 'test_links', ['owner_id'], schema='library')
    op.add_column('test_results', sa.Column('link_id', sa.Integer(), nullable=True), schema='library')
    op.create_foreign_key('fk_test_results_link', 'test_results', 'test_links', ['link_id'], ['id'],
                          source_schema='library', referent_schema='library', ondelete='SET NULL')
    op.create_index('ix_test_results_link_id', 'test_results', ['link_id'], schema='library')


def downgrade() -> None:
    op.drop_index('ix_test_results_link_id', 'test_results', schema='library')
    op.drop_constraint('fk_test_results_link', 'test_results', schema='library')
    op.drop_column('test_results', 'link_id', schema='library')
    op.drop_index('ix_test_links_owner_id', 'test_links', schema='library')
    op.drop_constraint('fk_test_links_owner', 'test_links', schema='library')
    op.drop_column('test_links', 'owner_id', schema='library')
