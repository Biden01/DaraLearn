"""Subject-aware Tutor with immutable question snapshots and cited resources."""
from alembic import op
import sqlalchemy as sa

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tutor_sessions", sa.Column("subject_id", sa.Integer(), sa.ForeignKey("subjects.id"), nullable=True))
    op.add_column("tutor_sessions", sa.Column("check_snapshots", sa.JSON(), nullable=True))
    op.add_column("tutor_sessions", sa.Column("first_task_snapshot", sa.JSON(), nullable=True))
    op.add_column("tutor_messages", sa.Column("resources", sa.JSON(), nullable=True))


def downgrade():
    op.drop_column("tutor_messages", "resources")
    for name in ("first_task_snapshot", "check_snapshots", "subject_id"):
        op.drop_column("tutor_sessions", name)
