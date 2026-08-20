"""add task description

Revision ID: 8e3059264b7f
Revises: ffffc30046f7
Create Date: 2026-08-20 03:59:19.403799

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "8e3059264b7f"
down_revision: Union[str, Sequence[str], None] = "ffffc30046f7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        "tasks",
        sa.Column("description", sa.String(), nullable=False, server_default=""),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("tasks", "description")
