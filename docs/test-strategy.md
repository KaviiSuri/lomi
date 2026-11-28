# Test strategy

Settled in [#22](https://github.com/KaviiSuri/lomi/issues/22). Tooling was settled in #8: Vitest, Testcontainers for Postgres and Redis, and a fake LLM. Domain terms are in [GLOSSARY.md](../GLOSSARY.md).

## Seams, by what is most likely to break

### 1. Integration

Runs on Testcontainers Postgres and Redis, the real worker and the fake extractor.

- **The five coordination tests** from [extraction-coordination.md](extraction-coordination.md): instant upload, killed worker, no duplicates, failure as a state, and FLUSHALL. The killed-worker test runs the worker as a child process and SIGKILLs it.
- **Supersede** (ADR 0007). v2 is uploaded while v1 is extracting. v1 ends `superseded` with no Values, v2 ends `extracted`, and a v1 that fails after the upload gets no automatic Retry.
- **Carry-over end to end.** v1 is extracted and reviewed, then v2 is uploaded, and the expected Values are Carried Over or back to pending with their Previous Value.
- **Review races.** A Review on a Value outside the Current Version's Current Extraction gets 409 `value_superseded`. Two Reviews on one Value at once give 409 `review_conflict` to one of them.

### 2. Pure rules

Unit tests with no IO.

- **The Verbatim matcher** (these tests already exist).
- **Content equality by Field Type.**
- **The Unchanged and Anchored decision**, as a table over real data:
  - the invoice v1 to v2 fixtures: due_date and total_amount changed, the other three carried;
  - #16's 90 live quote pairs, stored as fixture data;
  - the adversarial case: the old total reported beside a new passage.

### 3. LLM adapter

Tested with the AI SDK's mock language model from `ai/test` (ADR 0006).

- The schema is built from the Field Set.
- These become Gaps with their reasons: a non-Verbatim quote, content that does not parse as its Field Type, and a null.
- Timeouts, rate limits and invalid output map to their `llm_*` error codes.

### 4. API contract

Runs in-process through `app.request()` against Testcontainers Postgres, covering every route in [api-contracts.md](api-contracts.md):

- the success shape;
- each declared error code;
- 401 without a session.

### 5. Web smoke

One Playwright test against the compose stack, with the LLM faked by an env switch so CI needs no API key. It signs in as the demo Reviewer, uploads a PDF, waits for `extracted`, approves one Value and sees the progress move. It also proves the compose stack works end to end, not just `/health`.

## Test plumbing

- **The fake extractor** is one scripted fake of the extractor port. It can return given Values, hang, fail with a given `errorCode`, or wait a set delay.
- **Containers:** one Postgres and Redis pair per test file. `prisma migrate deploy` runs once, and tables are truncated between tests.
- **No coverage gate.**

## CI

There are no new jobs.

- The `pipeline` job runs `turbo lint build test`, which includes every Testcontainers test.
- The `compose` job adds the Playwright smoke after `docker compose up --wait`.
- The live eval and any benchmark stay out of CI.

## Live LLM eval

`pnpm eval` is opt-in and needs an API key. It runs the four fixtures through the real model (`LLM_MODEL`) N times each and checks:

- each Value against hand-written expected values per fixture;
- that every quote is Verbatim.

It reports accuracy, the Gap rate, tokens, latency and cost per document into `docs/eval.md`. It backs the README's model choice and gives the per-document cost.

## Not now

Benchmarks for 10,000 documents (read paths over a seeded database, worker throughput) are deferred as too early. The scale stance says to measure once the system works and a question needs an answer. The README's 10,000-documents section rests on reasoning plus the eval's per-document cost and latency until then.
