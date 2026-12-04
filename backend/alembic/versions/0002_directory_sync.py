"""Host directory synced from Microsoft 365: employee ids hold Entra object ids (36 characters),
and each row records where it came from and when it was last synced.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-02
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0002'
down_revision: str | None = '0001'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column('employee', 'id', type_=sa.String(length=36), existing_nullable=False)
    op.alter_column('visit', 'host_id', type_=sa.String(length=36), existing_nullable=False)
    op.add_column('employee', sa.Column('source', sa.String(length=16), nullable=False, server_default='manual'))
    op.add_column('employee', sa.Column('synced_at', sa.DateTime(timezone=True), nullable=True))
    op.create_index('ix_employee_email_lower', 'employee', [sa.text('lower(email)')], unique=False)


def downgrade() -> None:
    op.drop_index('ix_employee_email_lower', table_name='employee')
    op.drop_column('employee', 'synced_at')
    op.drop_column('employee', 'source')
    op.alter_column('visit', 'host_id', type_=sa.String(length=32), existing_nullable=False)
    op.alter_column('employee', 'id', type_=sa.String(length=32), existing_nullable=False)
