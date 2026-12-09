"""Жаңалықтар: картинка-баннер у новости; видеоуроки «Как пользоваться DaraUstaz»

Revision ID: 0039
Revises: 0038
"""
from alembic import op
import sqlalchemy as sa


revision = '0039'
down_revision = '0038'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('news', sa.Column('image', sa.String(300)))
    op.create_table(
        'tutorials',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('video_url', sa.String(500), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('published', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )


def downgrade() -> None:
    op.drop_table('tutorials')
    op.drop_column('news', 'image')
