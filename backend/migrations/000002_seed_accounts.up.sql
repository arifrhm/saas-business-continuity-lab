-- Seed initial demo accounts
INSERT INTO accounts (id, account_number, currency, balance, status, created_at, updated_at)
VALUES 
    ('11111111-1111-1111-1111-111111111111', 'ACC-CORP-ALPHA-1001', 'IDR', 10000000.0000, 'ACTIVE', NOW(), NOW()),
    ('22222222-2222-2222-2222-222222222222', 'ACC-CORP-BETA-2002', 'IDR', 5000000.0000, 'ACTIVE', NOW(), NOW()),
    ('33333333-3333-3333-3333-333333333333', 'ACC-SETTLEMENT-3003', 'IDR', 50000000.0000, 'ACTIVE', NOW(), NOW()),
    ('44444444-4444-4444-4444-444444444444', 'ACC-ESCROW-4004', 'IDR', 25000000.0000, 'ACTIVE', NOW(), NOW())
ON CONFLICT (account_number) DO NOTHING;

-- Initialize simulation controls defaults
INSERT INTO simulation_controls (key, enabled, config, updated_at)
VALUES
    ('worker_paused', FALSE, '{"reason": ""}'::jsonb, NOW()),
    ('duplicate_delivery_rate', FALSE, '{"rate_percent": 100}'::jsonb, NOW()),
    ('db_outage_simulated', FALSE, '{"error": "connection refused"}'::jsonb, NOW()),
    ('network_latency_ms', FALSE, '{"latency_ms": 1500}'::jsonb, NOW()),
    ('random_failure_rate', FALSE, '{"rate_percent": 30}'::jsonb, NOW()),
    ('primary_isolated', FALSE, '{"mode": "read_only_emergency"}'::jsonb, NOW())
ON CONFLICT (key) DO NOTHING;
