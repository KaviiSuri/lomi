# Postgres owns extraction state, and every Retry is a new Extraction

The Extraction row in Postgres is the only record of a job. A BullMQ job carries just `{ extractionId }`, with `jobId = extractionId`, and nothing in Redis is read back as state a user sees. The queued Extraction row is the outbox: the api commits it and then enqueues, and a reconcile in the worker (at startup and every 30 s) re-enqueues queued rows that have no live job and fails extracting rows whose job is not active. Every Retry, automatic or manual, and every recovery from a lost worker is a new Extraction (`sequence + 1`). Automatic Retries are capped by a `retryCount` column, and BullMQ runs with `attempts: 1`.

We measured that `FLUSHALL` drops queued and active BullMQ jobs with no event, so Redis cannot be trusted to remember work. That fact is what drives this design.

## Considered options

- **BullMQ `attempts` with backoff inside one Extraction.** Each failed try leaves no row and no transcript. The attempt counter lives in Redis, so a flush resets it.
- **Reset the same row from `extracting` to `queued` on recovery.** This needs fewer rows. But a lost run leaves no trace, and a worker that crash-loops on one PDF loops forever unless we add a separate counter.
- **A separate outbox table with a relay.** It duplicates what the queued Extraction row already records.

## Consequences

- A Version's Extraction history reads as a timeline, for example "lost, then extracted". The shown status never flips to `failed` between Retries, because the next Extraction is inserted in the same transaction that fails the previous one.
- Redis can lose everything. The only cost is a delay until the next reconcile, plus any backoff delays that were pending.
- Every write that changes an Extraction's status is conditional on the current status. That makes duplicate deliveries, racing workers and the reconcile safe to run at the same time.
