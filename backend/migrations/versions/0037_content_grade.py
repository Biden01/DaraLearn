"""Allow source material with an unconfirmed school grade; do not invent grade 8."""
from alembic import op
import sqlalchemy as sa

revision = "0037"
down_revision = "0036"
branch_labels = None
depends_on = None


def upgrade():
    op.alter_column("courses", "grade", existing_type=sa.Integer(), nullable=True)


def downgrade():
    # A downgrade must not invent a grade for content that has not been classified.
    if op.get_bind().execute(sa.text("SELECT count(*) FROM courses WHERE grade IS NULL")).scalar():
        raise RuntimeError("Classify courses with unknown grade before downgrading")
    op.alter_column("courses", "grade", existing_type=sa.Integer(), nullable=False)
