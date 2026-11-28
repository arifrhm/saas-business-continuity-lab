# Transaction State Machine & Flow

```
                      +-------------------+
                      |      CREATED      |
                      +---------+---------+
                                |
                                v
                      +-------------------+
                      |      PENDING      |
                      +---------+---------+
                                |
                                v
                      +-------------------+
                      |    PROCESSING     |
                      +----+---------+----+
                           |         |
          +----------------+         +----------------+
          v                                           v
+-------------------+                       +-------------------+
|     COMPLETED     |                       |      FAILED       |
| (Terminal State)  |                       | (Terminal State)  |
+-------------------+                       +-------------------+
```

## State Machine Rules

1. **`CREATED` -> `PENDING`**:
   Atomic transfer request received. Initial intent stored in `transactions`, immutable journal entry recorded, and payload enqueued to transactional `outbox_events`.

2. **`PENDING` -> `PROCESSING`**:
   Worker dequeues message from RabbitMQ and begins database execution.

3. **`PROCESSING` -> `COMPLETED`**:
   Source and destination accounts locked in deterministic order. Balance checks passed. Source balance debited, destination balance credited, journal completion entry recorded with before/after balance diffs.

4. **`PROCESSING` -> `FAILED`**:
   Insufficient balance or invalid account state encountered. Reason recorded, database rolled back, status set to `FAILED`.

5. **Terminal Invariance**:
   Once `COMPLETED` or `FAILED`, no transaction may undergo further transitions.
