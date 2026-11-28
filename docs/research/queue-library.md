# Research: Redis + TypeScript queue library (GitHub issue #14)

Date of research: 2026-11-28. All npm and GitHub numbers were read on that day.
Question: is there a clearly better modern Redis + TypeScript queue than BullMQ (with Bull Board) for per-document-version PDF extraction? Only a clear win changes the default.

## 1. Bottom line

- No candidate is a clear win over BullMQ. Keep BullMQ. Bull Board has a first-party Hono adapter.
- BullMQ is the only candidate that is both actively maintained and widely used: 6.7.10 released 2026-11-24, 87 releases in the last 6 months, about 13.1M downloads per week.
- Nothing in the Hono ecosystem is a queue. Hono has dashboards for BullMQ (`@bull-board/hono`, `@getworkbench/hono`), not a queue of its own.
- Measured with BullMQ 6.7.10 and Redis 8.10.3: a SIGKILLed worker's job came back after 63 s with default settings, and FLUSHALL silently loses queued and in-flight jobs with no recovery. Postgres must own the reconcile step whatever library is picked.
- Newer facts worth knowing: BullMQ 6 (2026-07-30) can also run on PostgreSQL, and `jobId` rejects `:` and digit-only strings.

## 2. Comparison table

Data from the npm registry and GitHub API, 2026-11-28. "Releases 6mo" means stable versions published since 2026-05-28.

| | BullMQ + Bull Board | Bee-Queue | groupmq | glide-mq | QStash / Workflow (Upstash) | pg-boss / Graphile Worker (aside) |
|---|---|---|---|---|---|---|
| Backing store | Redis 6.2+, Valkey, Dragonfly; also Postgres since v6 | Redis | Redis | Valkey/Redis 7+ via native Rust client | Hosted HTTP service, not self-hosted Redis | Postgres (out of scope) |
| Latest release | 6.7.10, 2026-11-24 | 2.0.0, 2025-12-08 | 1.1.0, 2025-11-26 | 0.20.0, 2026-10-24 | qstash 2.13.0 (2026-11-24), workflow 1.6.0 (2026-11-26) | pg-boss 12.40.0 (2026-11-25), graphile-worker 0.18.0 (2026-09-08) |
| Releases 6mo | 87 | 0 | 0 | 7 | 7 / 8 | 46 / 5 |
| Weekly downloads | 13,102,409 | 48,390 | 4,243 | 106,418 | 744,866 / 174,686 | 4,843,881 / 1,374,531 |
| License | MIT | MIT on npm (GitHub API says NOASSERTION) | MIT on npm (GitHub API says NOASSERTION) | Apache-2.0 | MIT | MIT |
| Open issues | 466 (9,637 stars) | 47 | 15 | not read | 11 (qstash-js) | not read |
| Retries / backoff | `attempts` + fixed, exponential, custom, jitter | `retries(n)` + immediate, fixed, exponential | not verified | exponential, fixed, custom, DLQ (README) | hosted retries + DLQ | n/a |
| Dedupe by id | `jobId` (ignored while job exists) plus `deduplication` option (simple, throttle, debounce) | `setId`, duplicate returns `job.id = null` | not verified | simple, throttle, debounce (README) | dedup feature (page does not explain it) | n/a |
| Stalled recovery | Built in, defaults 30 s lock, 30 s check, 1 stall allowed | `checkStalledJobs`, you must schedule it, `stallInterval` 5 s | not verified | per-job `lockDuration` (README) | n/a (service-side) | n/a |
| Dashboard | Bull Board (MIT, Hono adapter), Workbench (Hono adapter), QueueDash, Taskforce.sh (paid) | none built in, points to Arena | not verified | separate `@glidemq/dashboard` | Upstash console | n/a |
| Maintenance | Very active, large team org | One release in the last 12 months | Last push 2026-05-11, 0 releases in 12 months | Young (npm created 2026-02-15), single owner | Vendor-backed | Active |

Different category, one line each (not researched in depth, not Redis queue libraries):
- Quirrel: last release 1.14.1 on 2023-06-26, 957 downloads per week. Stale, exclude. https://registry.npmjs.org/quirrel
- Agenda: MongoDB, excluded by the brief.
- Temporal, Faktory, Inngest, Trigger.dev: workflow or job platforms with their own server or cloud. I did not research them. They fail "Redis coordinates, Postgres is system of record, thin worker" as stated, so treat as a different architecture.
- Redis Streams by hand: excluded by "nothing hand-rolled".
- pg-boss 12.40.0 and Graphile Worker 0.18.0 are maintained Postgres queues. They would remove the Redis/Postgres consistency problem but the README asks for a Redis-backed queue. Out of scope.
- @boringnode/queue 0.10.0 (created 2025-11-21, Node 24+ only, 22,688 per week) and `@stacksjs/bun-queue` 0.1.8 turned up in npm search. Not evaluated.

## 3. Findings per criterion

### 3.1 Maintenance and ecosystem

- BullMQ: 6.7.10 on 2026-11-24, 146 stable releases in the last 12 months. Repo pushed 2026-11-28. 466 open issues, large for a project this active. https://registry.npmjs.org/bullmq , https://api.github.com/repos/taskforcesh/bullmq
- BullMQ v6.0.0 shipped 2026-07-30 with pluggable backends (Redis and PostgreSQL). Breaking changes: legacy repeatable APIs removed, `debounce` option removed in favour of deduplication, `Queue.resume()` is async, flow jobs get UUID ids. https://docs.bullmq.io/guide/migrations/migrate-from-v5-to-v6
- Redis 6.2 or newer, or Valkey or Dragonfly. Works with ioredis, node-redis, Bun's Redis client and Valkey GLIDE. https://docs.bullmq.io/guide/introduction . The installed package contains `bun-redis-client`, `node-redis-client`, `ioredis-client` files (checked in `node_modules`).
- Latest-release notes list a Postgres lock-token fix (v6.7.9) and a dependency fix (v6.7.10). Nothing in the first release page mentions stalled or Redis regressions. https://github.com/taskforcesh/bullmq/releases
- Bull Board `@bull-board/api` 9.14.0 released 2026-11-21, 2.58M downloads per week, MIT, 14 open issues. `@bull-board/hono` 9.14.0, same date, 295,555 per week. Supports BullMQ `>= 5.56.0` and all of v6. https://github.com/felixmosh/bull-board
- Bee-Queue: one release in 12 months, no priorities and no repeatable jobs by its own README. https://github.com/bee-queue/bee-queue
- groupmq: 4,243 downloads per week, no release in 12 months. Not viable for a take-home that must be defended.
- glide-mq: very new, single owner, native Rust dependency, 96 GitHub stars. https://github.com/avifenesh/glide-mq
- Hono ecosystem search (npm search "hono queue", "hono bullmq", "hono worker redis", 2026-11-28): no Hono-native queue package. Only dashboards for BullMQ: `@getworkbench/hono` 0.9.1 (2026-06-01) and `@queuedash/api` 4.2.1 (2026-11-24).

### 3.2 Retries and backoff

- BullMQ: set `attempts`. No backoff means immediate retry. Fixed delay, exponential `2^(attempts-1) * delay` ms, custom strategy, optional jitter. A custom strategy returning -1 fails the job without retry. https://docs.bullmq.io/guide/retrying-failing-jobs
- Measured (E5), `attempts: 3`, `backoff: {type: "exponential", delay: 1000}`:
  ```
  attempt 1 at +8ms
  attempt 2 at +1051ms      (1 s backoff)
  attempt 3 at +3076ms      (2 s backoff)
  final state failed failedReason boom 3 attemptsMade 3
  ```
  This matches the documented formula. After `job.retry()` the job ran again and went back to failed.
- Bee-Queue: `retries(n)`, immediate, fixed, exponential. Fixed and exponential need `activateDelayedJobs` enabled on a queue. https://github.com/bee-queue/bee-queue

### 3.3 Dedupe by job id

- BullMQ docs: a job added with an existing id "will just be ignored". Removed jobs (manual, or `removeOnComplete`/`removeOnFail`) are not duplicates, so the id can be reused once the old job is gone. https://docs.bullmq.io/guide/jobs/job-ids
- Format rules, confirmed in source (`dist/cjs/classes/job.js`, `validateOptions`): ids cannot be digit-only strings, and cannot contain `:` (unless the id has exactly three colon-separated parts, kept for old repeatable jobs). Measured: `jobId: "doc1:v1"` threw `Custom Id cannot contain :`. So use `-` or `_`, for example `<documentId>-<versionId>`.
- Default finished-job retention is "keep" (completed and failed sets). `removeOnComplete` accepts `true`, a count, or `{age, count}`. Removal is lazy. https://docs.bullmq.io/guide/queues/auto-removal-of-jobs
- Measured (E1, E2) on Redis 8.10.3:
  ```
  E1  add jobId doc1-v1 twice (waiting): ids doc1-v1 / doc1-v1, kept payload {"n":1}, waiting count 1
  E2a default removeOnComplete, add same id after it completed: runs 1, completed count 1  (second add ignored, no re-run)
  E2b removeOnComplete:true, add same id after completion: runs 2   (id reusable, job ran again)
  E2c queue.remove(id) then re-add: ran again (runs 2)
  ```
  This is the caveat: with the default, a completed job's id blocks reprocessing forever, and with `removeOnComplete: true` the id gives no protection once the job finishes. A jobId is queue-level dedupe only for jobs that still exist. It cannot be the correctness guard for "same version must not duplicate". The Postgres side (unique key on document version plus idempotent writes) has to be.
- Newer `deduplication` option (v5 docs, `debounce` removed in v6): `{ id, ttl, extend, replace, keepLastIfActive }`. Simple mode (no ttl) ignores adds "as long as the job remains in an incomplete state" and releases the key on completion or failure. Manual `job.remove` also disables dedupe. https://docs.bullmq.io/guide/jobs/deduplication . The page does not say which version introduced it.
- Measured (E2d, simple mode): a second add while the first was active returned the first job's id (`1`), and a third add after completion ran again: total runs 2 for 3 adds.
  Reading: `deduplication` gives "no overlapping runs of one version" and frees the key after completion. A plain `jobId` gives "one run ever, until removed". Different semantics, both are only queue-side.
- Bee-Queue: `setId`, duplicate gives `job.id = null`. https://github.com/bee-queue/bee-queue

### 3.4 Stalled-job recovery

- Docs: a stalled job (lock not renewed) goes back to waiting, or to failed once it hit the max stall count. Docs do not list defaults. https://docs.bullmq.io/guide/workers/stalled-jobs
- Defaults from source (`bullmq/dist/esm/classes/worker.js` line 40, v6.7.10): `lockDuration: 30000`, `stalledInterval: 30000`, `maxStalledCount: 1`, `lockRenewTime = lockDuration / 2`, `concurrency: 1`.
- Measured (E3), default settings, job of 3 s, worker1 SIGKILLed 1.5 s in, worker2 started immediately:
  ```
  W pid 80965 started job doc-v1 attemptsStarted 1 stalledCounter 0 08:42:28.920
  KILLED worker1 (SIGKILL)                                         08:42:30.313
  W pid 80998 started job doc-v1 attemptsStarted 2 stalledCounter 1 08:43:30.419
  final state completed ... secs since kill 63.2
  ```
  So default recovery is about 60 s after the crash (two checker passes), not 30 s. Tunable via `lockDuration` and `stalledInterval`, with the cost of more lock traffic.
- Measured (E3b), `lockDuration 2000, stalledInterval 1000, maxStalledCount 1`, worker killed three times in a row:
  ```
  after 3 crashes: state failed failedReason: job stalled more than allowable limit stalledCounter 2
  ```
  Consequence: crash-looping a worker (OOM on a big PDF) can push a job to `failed` by BullMQ itself. That is fine for "visible retryable state", but Postgres has to learn about it (via the `failed` event or a sweeper).
- `attemptsStarted` and `stalledCounter` are separate from `attemptsMade`. A stall is not counted as a failed attempt.
- Docs advice: close workers on SIGINT and SIGTERM, attach a worker `error` listener, and keep the event loop free so locks renew. https://docs.bullmq.io/guide/going-to-production
- Bee-Queue: you schedule `checkStalledJobs` yourself, default `stallInterval` 5000 ms. https://github.com/bee-queue/bee-queue

### 3.5 Behaviour after FLUSHALL

- BullMQ docs say persistence (AOF) must be configured by you and `maxmemory-policy` must be `noeviction`. They do not say what happens on data loss. https://docs.bullmq.io/guide/going-to-production
- Measured (E4), lockDuration 2000, one 4 s job active, one delayed job queued, then `FLUSHALL`:
  ```
  before flush keys: 10
  FLUSHALL done; keys now: 0
  worker error event: could not renew lock for job active-v1   (x5)
  job fn returned active-v1
  worker error event: Missing key for job active-v1. moveToFinished   (x2)
  after active job returned: keys []
  getJob(active-v1): undefined
  new job after flush: completed, total job starts: 2
  ```
  Findings: the worker process survives and keeps working on new jobs. The active job runs to the end but its result is dropped (only `error` events). The delayed job is gone. Nothing re-queues anything. A BullMQ `failed` event does not fire for the lost job.
  So the README's FLUSHALL requirement cannot be met by BullMQ alone, with any library. It needs a Postgres-driven reconcile on worker start (and probably periodic): find documents in `queued` or `extracting` with no live job, then re-enqueue or mark retryable. This is a decision for Kavii and an ADR. I only report the fact.
- Run on a Redis without persistence, a Redis restart gives the same result as FLUSHALL.

### 3.6 Dashboard story

- Bull Board: MIT, adapters for Hono, Express, Fastify, Koa, Hapi, H3, Elysia, Bun, NestJS. Supports BullMQ and Bull. Features listed: schedulers, flows graph, opt-in beta metrics package, read-only mode, a visibility guard option. No auth guidance on the README page. https://github.com/felixmosh/bull-board
- Workbench (`@getworkbench/hono` 0.9.1): BullMQ only, MIT, basic auth on by default, standalone Docker image, 458 stars, npm package created 2026-05-24, last release 2026-06-01 (about 6 months before today). Young. https://github.com/pontusab/workbench
- QueueDash (`@queuedash/api` 4.2.1, 2026-11-24, Node 22+): exists on npm, not evaluated further.
- Taskforce.sh: made by the BullMQ team, hosted, no permanent free tier (15-day trial, then $19.95 per month for 1 connection), on-prem edition exists. https://taskforce.sh
- Bee-Queue: Arena is a separate tool. https://github.com/bee-queue/bee-queue

### 3.7 Runtime compatibility

- BullMQ v6 declares `node >=14.18.0` and supports Bun's Redis client. https://docs.bullmq.io/guide/migrations/migrate-from-v5-to-v6 , https://docs.bullmq.io/guide/introduction
- I ran everything on Node v24.22.2 with ioredis 6.1.0 and Redis 8.10.3. Not run on Bun.
- BullMQ Postgres backend: needs PostgreSQL 13+ and `pg`, selected with `createPostgresBackend`. Docs call Redis "the default and the most battle-tested option" and state about 1.5 to 2x lower sustained throughput on Postgres. https://docs.bullmq.io/guide/postgresql

## 4. What I could not verify

- groupmq: retries, dedupe, stalled behaviour and license not read. Dropped on maintenance (0 releases in 12 months).
- glide-mq: only README-level claims, not run. Single owner, 0.x version.
- Upstash QStash and Workflow: the getting-started page does not describe the dedup id. Not run, needs an account and public HTTP endpoint.
- Temporal, Faktory, Inngest, Trigger.dev: not researched.
- Workbench release history and QueueDash features: only the README and npm metadata.
- Bull Board auth options in detail: README page gives no guidance, I did not read its docs site.
- Which BullMQ version introduced `deduplication`: docs page does not say.
- Bee-Queue and BullMQ were not compared on performance. Throughput was out of scope.
- Behaviour on Bun, and on managed Redis with eviction or Cluster: not run.
- Whether Bull Board v9 works unchanged against BullMQ on the Postgres backend: the README says v6 queues stored in PostgreSQL are supported, I did not run it.
- Open-issue health: only raw counts, I did not triage issues.
- Experiments used a local Redis 8.10.3 (Homebrew) on port 6390, scripts outside the repo. No API key was needed, and no PDF parsing was run since it is irrelevant to the queue question.

## 5. Recommendation (mine, not a decision)

Recommendation: keep BullMQ as the queue and Bull Board (`@bull-board/hono`) as the dashboard. Put the queue behind the port so the library can change later.

Why:
- Door type: the library choice is a two-way door if the adapter is thin (enqueue, handler, status events). The real one-way decisions sit elsewhere: what Redis owns versus Postgres, and where the "same version once" guard lives. Those are independent of BullMQ versus any alternative.
- Leverage: BullMQ already covers retries with backoff, stalled recovery, delayed jobs, a Hono-ready dashboard, and the biggest user base (13.1M per week). Every alternative loses on at least one of maintenance, dashboard, or adoption, and none fixes the FLUSHALL gap, which is the same for all Redis queues. Switching buys no impact for the effort.
- Not a clear win: pg-boss and Graphile Worker would remove the Redis/Postgres consistency problem entirely, and BullMQ 6 can now run on Postgres too. The README explicitly says Redis-backed queue, so I do not recommend it, but it is a legitimate answer to "how do the two stay consistent" that Kavii could weigh.

Facts to design around (each is a decision for Kavii, listed so none is made silently):
- Use jobId `<documentId>-<versionId>` style (no `:`, not digits only). Treat it as a convenience, not as the duplicate guard. With the default (keep) retention a finished id blocks re-run forever, which also blocks the "impatient user retry" unless the old job is removed first. With `removeOnComplete: true` the id gives no protection after completion.
- Default crash recovery is about 60 s. Tuning is cheap, but it is a choice with a tradeoff (more lock traffic, more false stalls on long LLM calls).
- `maxStalledCount` 1 can fail a job after repeated crashes. Postgres needs to see that outcome.
- FLUSHALL drops queued and in-flight jobs without any event. A reconcile step driven by Postgres is required, and it needs its own test (Vitest + Testcontainers can flush Redis and assert).

Tradeoff accepted by keeping BullMQ: 466 open issues and a big surface (a v6 break just landed on 2026-07-30), in exchange for the strongest maintenance and the least custom code. If the adapter stays small, moving off BullMQ later costs a few files.
