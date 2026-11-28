# Data Model & Schema Specification

All financial transactions use fixed-point `NUMERIC(18, 4)` columns to prevent floating-point inaccuracies.

## Core Relational Tables

### 1. `accounts`
- `id` (UUID, Primary Key)
- `account_number` (VARCHAR(64), Unique, Not Null)
- `currency` (VARCHAR(3), Default 'IDR')
- `balance` (NUMERIC(18, 4), Check `balance >= 0`)
- `status` (VARCHAR(20), 'ACTIVE' | 'FROZEN' | 'CLOSED')
- `created_at`, `updated_at` (TIMESTAMPTZ)

### 2. `transactions`
- `id` (UUID, Primary Key)
- `idempotency_key` (VARCHAR(128), Unique, Not Null)
- `source_account_id` (UUID, Foreign Key -> `accounts.id`)
- `destination_account_id` (UUID, Foreign Key -> `accounts.id`)
- `amount` (NUMERIC(18, 4), Check `amount > 0`)
- `currency` (VARCHAR(3), Default 'IDR')
- `status` (VARCHAR(32), Enum state)
- `failure_reason` (TEXT, Nullable)
- `created_at`, `updated_at` (TIMESTAMPTZ)

### 3. `transaction_journal` (IMMUTABLE AUDIT RECORD)
- `id` (BIGSERIAL, Primary Key)
- `transaction_id` (UUID, Foreign Key -> `transactions.id`)
- `event_type` (VARCHAR(64))
- `previous_state` (VARCHAR(32))
- `new_state` (VARCHAR(32))
- `metadata` (JSONB, Balance diffs before & after)
- `created_at` (TIMESTAMPTZ)

### 4. `outbox_events`
- `id` (UUID, Primary Key)
- `aggregate_id` (UUID)
- `event_type` (VARCHAR(64))
- `payload` (JSONB)
- `published_at` (TIMESTAMPTZ, Nullable)
- `retry_count` (INT, Default 0)
- `created_at` (TIMESTAMPTZ)

### 5. `processed_messages`
- `message_id` (VARCHAR(128))
- `consumer_name` (VARCHAR(64))
- `processed_at` (TIMESTAMPTZ)
- Primary Key: `(message_id, consumer_name)`

### 6. `reconciliation_runs` & `reconciliation_items`
Records automated reconciliation audits comparing calculated ledger balance against actual balance, tracking total, matched, missing, duplicate, and mismatched records.

### 7. `recovery_runs` & `backup_checkpoints`
Logs disaster recovery checkpoints and measures empirical **RTO** (Recovery Time Objective in seconds) and **RPO** (Recovery Point Objective, guaranteed 0.00s data loss).
