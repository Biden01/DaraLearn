"""Видеоуроки: вторая ссылка — вертикальное видео 9:16 для телефона

Revision ID: 0040
Revises: 0039
"""
from alembic import op
import sqlalchemy as sa


revision = '0040'
down_revision = '0039'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('tutorials', sa.Column('video_url_mobile', sa.String(500)))


def downgrade() -> None:
    op.drop_column('tutorials', 'video_url_mobile')
