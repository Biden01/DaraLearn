"""Versioned learning content, private assets and immutable quiz snapshots.

Revision ID: 0035
Revises: 0034
"""
from alembic import op
import sqlalchemy as sa

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def upgrade():
    for table in ("subjects", "courses"):
        op.add_column(table, sa.Column("source", sa.String(10), nullable=False, server_default="seed"))
    op.create_table("content_sources",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("inventory", sa.JSON(), nullable=False))
    op.create_table("content_assets",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("source_id", sa.String(64), sa.ForeignKey("content_sources.id"), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("mime", sa.String(80), nullable=False),
        sa.Column("locator", sa.JSON(), nullable=False),
        sa.Column("visibility", sa.String(20), nullable=False),
        sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table("lesson_resources",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("slug", sa.String(120), nullable=False, unique=True),
        sa.Column("lesson_id", sa.Integer(), sa.ForeignKey("lessons.id"), nullable=False, index=True),
        sa.Column("source_id", sa.String(64), sa.ForeignKey("content_sources.id"), nullable=False),
        sa.Column("title", sa.JSON(), nullable=False),
        sa.Column("blocks", sa.JSON(), nullable=False),
        sa.Column("provenance", sa.JSON(), nullable=False),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("review", sa.JSON(), nullable=False),
        sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("order", sa.Integer(), nullable=False))
    op.create_table("task_versions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("task_id", sa.Integer(), sa.ForeignKey("tasks.id"), nullable=False, index=True),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("family", sa.String(150), nullable=False, index=True),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("review", sa.JSON(), nullable=False),
        sa.Column("published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("task_id", "content_hash"))
    op.add_column("tasks", sa.Column("content_version_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_tasks_content_version", "tasks", "task_versions", ["content_version_id"], ["id"])
    op.create_table("question_exposures",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("family", sa.String(150), nullable=False),
        sa.Column("reason", sa.String(30), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("user_id", "family"))
    op.add_column("attempts", sa.Column("task_snapshots", sa.JSON(), nullable=True))
    op.add_column("learning_events", sa.Column("answer_payload", sa.JSON(), nullable=True))
    op.add_column("learning_events", sa.Column("task_version_id", sa.Integer(), sa.ForeignKey("task_versions.id"), nullable=True))
    op.alter_column("learning_events", "choice", existing_type=sa.Integer(), nullable=True)


def downgrade():
    # Existing typed answers cannot be represented by an old integer answer.
    # Keep choice nullable on downgrade so history is never fabricated or deleted.
    op.drop_column("learning_events", "task_version_id")
    op.drop_column("learning_events", "answer_payload")
    op.drop_column("attempts", "task_snapshots")
    op.drop_table("question_exposures")
    op.drop_constraint("fk_tasks_content_version", "tasks", type_="foreignkey")
    op.drop_column("tasks", "content_version_id")
    for table in ("task_versions", "lesson_resources", "content_assets", "content_sources"):
        op.drop_table(table)
    for table in ("courses", "subjects"):
        op.drop_column(table, "source")
