"""Тест из библиотеки → классу: ссылка привязана к классу, результат — к ученику, если он вошёл

Revision ID: 0030
Revises: 0029
"""
from alembic import op
import sqlalchemy as sa


revision = '0030'
down_revision = '0029'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('test_links', sa.Column('class_id', sa.Integer(), sa.ForeignKey('public.classes.id', ondelete='SET NULL'),
                                          nullable=True), schema='library')
    op.create_index('ix_test_links_class_id', 'test_links', ['class_id'], schema='library')
    op.add_column('test_results', sa.Column('student_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='SET NULL'),
                                            nullable=True), schema='library')
    op.create_index('ix_test_results_student_id', 'test_results', ['student_id'], schema='library')


def downgrade() -> None:
    op.drop_index('ix_test_results_student_id', 'test_results', schema='library')
    op.drop_column('test_results', 'student_id', schema='library')
    op.drop_index('ix_test_links_class_id', 'test_links', schema='library')
    op.drop_column('test_links', 'class_id', schema='library')
