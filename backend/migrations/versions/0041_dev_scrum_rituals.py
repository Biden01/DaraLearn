"""Scrum: дата готовности карточки (burndown), спринты с ретроспективой, daily stand-up

Revision ID: 0041
Revises: 0040
"""
from alembic import op
import sqlalchemy as sa


revision = '0041'
down_revision = '0040'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('dev_tasks', sa.Column('done_at', sa.DateTime(timezone=True)))
    # карточки, уже лежащие в «Готово», считаем готовыми с последней правки
    op.execute("UPDATE dev_tasks SET done_at = updated_at WHERE \"column\" = 'done'")

    op.create_table('dev_sprints',
    sa.Column('number', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('started_at', sa.DateTime(timezone=True)),
    sa.Column('closed_at', sa.DateTime(timezone=True)),
    sa.Column('retro_good', sa.Text(), server_default='', nullable=False),
    sa.Column('retro_improve', sa.Text(), server_default='', nullable=False),
    sa.Column('retro_actions', sa.Text(), server_default='', nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('number')
    )
    # уже закрытые спринты: дату закрытия берём по последней правке их карточек, начало неизвестно
    op.execute("INSERT INTO dev_sprints (number, closed_at) "
               "SELECT sprint, max(updated_at) FROM dev_tasks WHERE sprint IS NOT NULL GROUP BY sprint")

    op.create_table('dev_standups',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('day', sa.Date(), nullable=False),
    sa.Column('member', sa.String(length=20), nullable=False),
    sa.Column('yesterday', sa.Text(), server_default='', nullable=False),
    sa.Column('today', sa.Text(), server_default='', nullable=False),
    sa.Column('blockers', sa.Text(), server_default='', nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('day', 'member', name='uq_dev_standups_day_member')
    )
    op.create_index('ix_dev_standups_day', 'dev_standups', ['day'])


def downgrade() -> None:
    op.drop_table('dev_standups')
    op.drop_table('dev_sprints')
    op.drop_column('dev_tasks', 'done_at')
