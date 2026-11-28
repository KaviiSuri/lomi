# Extraction coordination and recovery

Settled in [#18](https://github.com/KaviiSuri/lomi/issues/18). Domain terms are in [GLOSSARY.md](../GLOSSARY.md), the schema is in [data-model.md](data-model.md), and the hard-to-reverse part is [ADR 0004](adr/0004-postgres-owns-extraction-state.md).

## The Redis/Postgres line

- **Postgres** holds every Extraction with its status, `retryCount`, error, timings, transcript and Values. This is everything a user can see.
- **Redis** holds BullMQ jobs whose payload is `{ extractionId }` and whose `jobId` is the `extractionId`. A UUIDv7 has no `:` and is never all digits, so BullMQ accepts it. Redis tells a worker which row to pick up next, and nothing more. Losing it costs a delay, never data.

## Upload

1. Write the PDF to FileStorage.
2. In one transaction, insert the Document, the Version and an Extraction (`queued`, `retryCount = 0`).
3. Commit, then enqueue.
4. Respond 201 with `queued`.

**A new Version** (`POST /documents/:id/versions`) follows the same steps. Step 2 also takes a row lock on the Document (`SELECT ... FOR UPDATE`) and sets any queued or extracting Extraction of an earlier Version to `superseded` (ADR 0007). The superseded run is not aborted: its final write matches no row and is dropped.

If the enqueue fails (Redis down), the api still returns 201 and logs a warning, and the reconcile enqueues the row later. If the transaction fails, the api returns 5xx and leaves an orphan PDF, which is harmless. The api never enqueues before it commits.

## Worker

The job handler loads the Extraction by id and branches on its status:

| Status found | Meaning | Action |
|---|---|---|
| `queued` | normal | Claim it with `UPDATE ... SET status='extracting', startedAt=now() WHERE id=$1 AND status='queued'`, then run |
| `extracting` | the previous holder died (BullMQ stall redelivery) | Treat it as lost (see below), then ack |
| `extracted` or `failed` | duplicate delivery | Ack and do nothing |
| `superseded` | a newer Version arrived first (ADR 0007) | Ack and do nothing |

The run:

1. Parse the PDF. Insert ParsedText if it is missing, in its own commit. Later Extractions of the Version reuse it.
2. Call the LLM through the extractor port, with a 60 s `AbortSignal` timeout.
3. In one transaction, insert the Values, the transcript and the carry-over Reviews (#19), then set `extracted` with `WHERE status='extracting'`. If that update matches no row, the Extraction was already resolved elsewhere: roll back and drop the result.

`@@unique([extractionId, fieldKey])` is the backstop. Two workers racing on one row can waste an LLM call but cannot write Values twice.

**Failure.** In one transaction, set `failed` with `errorCode` and `errorMessage` (`WHERE status='extracting'`). The transaction takes the Document's row lock. If the code is retryable, `retryCount < 2` and the Version is still the Current Version, insert the next Extraction (`queued`, `retryCount + 1`) in the same transaction. After commit, enqueue it delayed: 5 s before the first automatic Retry, 30 s before the second. The partial unique allows the insert, because the previous Extraction is no longer in flight.

**Lost.** The same failure path with `worker_lost`, run by the handler (stall redelivery) or by the reconcile.

**Shutdown.** On SIGTERM the worker:
1. Stops taking jobs.
2. Aborts the in-flight LLM call.
3. Runs the failure path with `worker_stopped`, enqueuing the next Extraction with no delay.
4. Exits.

After `docker compose restart`, the new worker picks the run up straight away instead of waiting for a stall.

**BullMQ settings.**
- `attempts: 1`, so our code owns Retries.
- `lockDuration` and `stalledInterval` 15 s, so a killed worker's job returns in about 30 s instead of the measured 63 s with defaults. `maxStalledCount` stays at 1.
- Concurrency 2.
- Finished jobs kept 24 h for Bull Board.

## Reconcile

It runs in the worker at startup and every 30 s, as a `setInterval`, not a BullMQ repeatable job, because a flush would delete that too. It is safe with several workers because every write is conditional.

| Extraction | BullMQ job | Action |
|---|---|---|
| `queued` | missing, completed or failed | Remove any stale job, then add it again |
| `queued` | waiting, delayed or active | Leave it |
| `extracting` | active | Leave it; stall detection covers a dead holder |
| `extracting` | missing, completed or failed | Lost: `worker_lost` through the failure path |

This covers a failed enqueue at upload, `FLUSHALL` with or without a restart, a Redis restart without persistence, and a job that BullMQ failed itself after too many stalls. Redis persistence is left at the image defaults, and correctness does not depend on it.

## Error codes

Stable snake_case text in `errorCode`. Whether a code retries is a property of the code in core, not a column. #16 may rename or split the `llm_*` codes.

| Code | When | Automatic Retry |
|---|---|---|
| `pdf_unreadable` | the parser throws | no |
| `pdf_no_text` | Parsed Text is empty or only whitespace (a scanned PDF) | no |
| `llm_timeout` | our 60 s abort | yes |
| `llm_rate_limited` | the provider returns 429 | yes |
| `llm_unavailable` | the provider returns 5xx, or the network fails | yes |
| `llm_output_invalid` | no schema-valid output after the AI SDK's own repair | yes |
| `llm_rejected` | any other 4xx: auth, bad request, refusal | no |
| `worker_lost` | the worker died mid-run | yes |
| `worker_stopped` | graceful shutdown aborted the run | yes |
| `internal` | an unexpected exception in our code | no |

Gaps are not errors. An Extraction whose Values are all Gaps is `extracted`.

## Manual Retry

A Reviewer's Retry inserts a new `queued` Extraction (`sequence + 1`, `retryCount = 0`) and enqueues it, the same way as upload. It is allowed whenever nothing is in flight, so it works after `extracted` too: that is a re-extract of the same Version, and carry-over (#19) applies. If one is already queued or extracting, the partial unique rejects the insert and the api returns 409. A Retry on a Version that is no longer the Current Version also returns 409 (`version_superseded`, ADR 0007). The UI offers Retry only on `failed`. The endpoint path belongs to #21.

## How each brief guarantee is proven

Integration tests on Testcontainers Postgres and Redis with the fake LLM (#8). #22 owns the suite.

1. **Upload is instant.** The fake LLM never resolves, and `POST /documents` returns 201 `queued`.
2. **A killed worker.** The worker runs as a child process with the fake LLM hanging. The test SIGKILLs it and starts a new one with 1 s stall settings. The first Extraction ends `failed` with `worker_lost`, and the next ends `extracted`.
3. **No duplicates.** The test covers three cases:
   - the same job delivered twice at once;
   - the reconcile running during a live run;
   - two simultaneous manual Retries.

   The number of Values equals the Field Set size, and exactly one Retry gets a 409.
4. **Failure is a state.** A non-retryable error ends `failed` with its code, and a manual Retry then ends `extracted`. A retryable error at the cap stops after three Extractions.
5. **FLUSHALL.** The test flushes mid-run and restarts the worker. The run ends `extracted` or retryable `failed`, and existing Values and Reviews are unchanged.

The README lists the manual checks for a grader: `docker compose restart worker`, `docker compose kill worker`, and `redis-cli FLUSHALL` followed by `docker compose restart`.

## Handed on

- **#19:** carry-over runs inside the final transaction.
- **#16:** what the transcript holds for a failed call, and the final `llm_*` codes.
- **#22:** the five tests above.
- **#21:** the manual Retry endpoint path and the 409 shape.
- **#20:** settled in ADR 0007: a new Version supersedes an in-flight Extraction, with a `superseded` status.
