"""Email outbox (one row per mail VAMS means to send) and the single-use Approve / Reject links sent to hosts
(only a SHA-256 of each link token is stored).

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-02
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0003'
down_revision: str | None = '0002'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('host_action_token',
    sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('visit_id', sa.String(length=20), nullable=False),
    sa.Column('host_id', sa.String(length=36), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('used_decision', sa.String(length=16), nullable=True),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['visit_id'], ['visit.id'], name=op.f('fk_host_action_token_visit_id_visit')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_host_action_token')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_host_action_token_token_hash'))
    )
    op.create_index('ix_host_action_token_visit', 'host_action_token', ['visit_id'], unique=False)
    op.create_table('mail_outbox',
    sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('kind', sa.String(length=40), nullable=False),
    sa.Column('visit_id', sa.String(length=20), nullable=True),
    sa.Column('to_address', sa.String(length=320), nullable=True),
    sa.Column('context', sa.String(length=200), nullable=True),
    sa.Column('status', sa.String(length=16), nullable=False),
    sa.Column('mode', sa.String(length=8), nullable=True),
    sa.Column('subject', sa.String(length=300), nullable=True),
    sa.Column('attempts', sa.Integer(), nullable=False),
    sa.Column('last_error', sa.Text(), nullable=True),
    sa.Column('processed_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['visit_id'], ['visit.id'], name=op.f('fk_mail_outbox_visit_id_visit')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_mail_outbox'))
    )
    op.create_index('ix_mail_outbox_status', 'mail_outbox', ['status'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_mail_outbox_status', table_name='mail_outbox')
    op.drop_table('mail_outbox')
    op.drop_index('ix_host_action_token_visit', table_name='host_action_token')
    op.drop_table('host_action_token')
