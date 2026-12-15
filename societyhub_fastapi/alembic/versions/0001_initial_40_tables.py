"""Initial 40-table SocietyHub MySQL 8 schema

Revision ID: 0001_initial_40
Revises:
Create Date: 2026-12-15
"""
from alembic import op
from app.database.base import Base
import app.models  # noqa: F401

revision = "0001_initial_40"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind, checkfirst=True)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
