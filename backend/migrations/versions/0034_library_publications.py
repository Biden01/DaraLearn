"""Публикация ИИ-материалов учителей в каталог (заявка → модерация → карточка с автором) и оценка генераций учителем

Revision ID: 0034
Revises: 0033
"""
from alembic import op
import sqlalchemy as sa


revision = '0034'
down_revision = '0033'
branch_labels = None
depends_on = None

TZ = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        'material_publications',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('material_id', sa.Integer(), sa.ForeignKey('library.teaching_materials.id', ondelete='SET NULL'),
                  unique=True),
        sa.Column('author_id', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('kind', sa.String(20), nullable=False),
        sa.Column('title', sa.String(300), nullable=False),
        sa.Column('subject', sa.String(100)),
        sa.Column('grade', sa.String(50)),
        sa.Column('topic', sa.String(300)),
        sa.Column('content', sa.JSON(), nullable=False),
        sa.Column('status', sa.String(10), nullable=False, server_default='pending'),
        sa.Column('reason', sa.Text()),
        sa.Column('card_id', sa.Integer(), sa.ForeignKey('library.cards.id', ondelete='SET NULL'), unique=True),
        sa.Column('reviewed_by', sa.Integer(), sa.ForeignKey('public.users.id', ondelete='SET NULL')),
        sa.Column('reviewed_at', TZ),
        sa.Column('created_at', TZ, nullable=False, server_default=sa.func.now()),
        schema='library')
    op.create_index('ix_material_publications_author_id', 'material_publications', ['author_id'], schema='library')
    op.create_index('ix_material_publications_status', 'material_publications', ['status'], schema='library')
    # «Қалай шықты?» — оценка учителя под каждой генерацией и что не понравилось
    op.add_column('teaching_materials', sa.Column('rating', sa.Integer()), schema='library')
    op.add_column('teaching_materials', sa.Column('rating_issues', sa.JSON()), schema='library')
    op.add_column('teaching_materials', sa.Column('rating_text', sa.Text()), schema='library')
    op.add_column('teaching_materials', sa.Column('rated_at', TZ), schema='library')
    op.add_column('teaching_materials', sa.Column(
        'feedback_id', sa.Integer(), sa.ForeignKey('library.feedback.id', ondelete='SET NULL')), schema='library')


def downgrade() -> None:
    for c in ('feedback_id', 'rated_at', 'rating_text', 'rating_issues', 'rating'):
        op.drop_column('teaching_materials', c, schema='library')
    op.drop_table('material_publications', schema='library')
