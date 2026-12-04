"""DaraUstaz: таксономия библиотеки — предмет платформы, ступень, «для всех предметов»

Revision ID: a7b8c9d0e1f2
Revises: f6a7b8c9d0e1
"""
import sqlalchemy as sa
from alembic import op

revision = "a7b8c9d0e1f2"
down_revision = "f6a7b8c9d0e1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # предмет Ustaz -> предмет платформы (slug из public.subjects DaraLearn) и раздел внутри него
    op.add_column("subjects", sa.Column("platform_slug", sa.String(50), nullable=True))
    op.add_column("subjects", sa.Column("section", sa.String(30), nullable=True))
    # «Балабақша», «Бастауыш» — это ступени, а не предметы
    op.add_column("subjects", sa.Column("is_level", sa.Boolean(), nullable=False, server_default=sa.false()))
    # ступень: preschool | primary (1–4) | basic (5–9) | senior (10–11)
    op.add_column("cards", sa.Column("level", sa.String(12), nullable=True))
    op.add_column("cards", sa.Column("for_all_subjects", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_index("ix_cards_level", "cards", ["level"])
    op.create_table(
        "card_platform_subject",
        sa.Column("card_id", sa.Integer(), sa.ForeignKey("cards.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("slug", sa.String(50), primary_key=True),
        sa.Column("section", sa.String(30), nullable=True),
    )
    op.create_index("ix_card_platform_subject_slug", "card_platform_subject", ["slug"])


def downgrade() -> None:
    op.drop_index("ix_card_platform_subject_slug", table_name="card_platform_subject")
    op.drop_table("card_platform_subject")
    op.drop_index("ix_cards_level", table_name="cards")
    op.drop_column("cards", "for_all_subjects")
    op.drop_column("cards", "level")
    op.drop_column("subjects", "is_level")
    op.drop_column("subjects", "section")
    op.drop_column("subjects", "platform_slug")
