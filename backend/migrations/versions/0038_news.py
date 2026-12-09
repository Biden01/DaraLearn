"""Жаңалықтар: новости и новые функции платформы, отметка «прочитал до»

Revision ID: 0038
Revises: 0037
"""
from alembic import op
import sqlalchemy as sa


revision = '0038'
down_revision = '0037'
branch_labels = None
depends_on = None

TZ = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        'news',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('kind', sa.String(10), nullable=False),
        sa.Column('audience', sa.JSON(), nullable=False),
        sa.Column('pinned', sa.Boolean(), nullable=False),
        sa.Column('published', sa.Boolean(), nullable=False),
        sa.Column('published_at', TZ),
        sa.Column('author_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('created_at', TZ, nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', TZ, nullable=False, server_default=sa.text('now()')),
    )
    op.create_index(op.f('ix_news_published'), 'news', ['published'])
    op.create_index(op.f('ix_news_published_at'), 'news', ['published_at'])
    op.create_index(op.f('ix_news_created_at'), 'news', ['created_at'])
    op.create_table(
        'news_seen',
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('seen_at', TZ, nullable=False),
    )


def downgrade() -> None:
    op.drop_table('news_seen')
    op.drop_table('news')
