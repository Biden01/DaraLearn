"""БЖБ/ТЖБ онлайн: ссылка ученикам и работы с баллами по дескрипторам

Revision ID: 0031
Revises: 0030
"""
from alembic import op
import sqlalchemy as sa


revision = '0031'
down_revision = '0030'
branch_labels = None
depends_on = None

TZ = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        'sor_links',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('material_id', sa.Integer(), sa.ForeignKey('library.teaching_materials.id', ondelete='CASCADE'), nullable=False),
        sa.Column('owner_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('class_id', sa.Integer(), sa.ForeignKey('public.classes.id', ondelete='SET NULL'), nullable=True),
        sa.Column('code', sa.String(32), nullable=False, unique=True),
        sa.Column('group_name', sa.String(200)),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('expires_at', TZ),
        sa.Column('created_at', TZ, nullable=False, server_default=sa.func.now()),
        schema='library')
    for c in ('material_id', 'owner_id', 'class_id'):
        op.create_index(f'ix_sor_links_{c}', 'sor_links', [c], schema='library')
    op.create_table(
        'sor_answers',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('link_id', sa.Integer(), sa.ForeignKey('library.sor_links.id', ondelete='CASCADE'), nullable=False),
        sa.Column('student_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='SET NULL'), nullable=True),
        sa.Column('student_name', sa.String(200), nullable=False),
        sa.Column('token', sa.String(32), nullable=False, unique=True),
        sa.Column('answers', sa.JSON(), nullable=False),
        sa.Column('marks', sa.JSON()),
        sa.Column('comment', sa.Text()),
        sa.Column('points', sa.Integer()),
        sa.Column('max_points', sa.Integer(), nullable=False),
        sa.Column('seconds', sa.Integer()),
        sa.Column('submitted_at', TZ, nullable=False, server_default=sa.func.now()),
        sa.Column('graded_at', TZ),
        schema='library')
    op.create_index('ix_sor_answers_link_id', 'sor_answers', ['link_id'], schema='library')
    op.create_index('ix_sor_answers_student_id', 'sor_answers', ['student_id'], schema='library')


def downgrade() -> None:
    op.drop_table('sor_answers', schema='library')
    op.drop_table('sor_links', schema='library')
