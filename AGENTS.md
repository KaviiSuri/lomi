# AGENTS.md

## Decision authority

Kavii makes every technical decision in this repo. The agent finds facts; Kavii decides.

The test: if an interviewer could ask "why did you do it this way?", it is a decision. README.md is an evaluated take-home where every choice is scored and defended in interview, so the bar is low. This includes:

- Anything README.md leaves open: package boundaries, libraries, schema, API contracts, the Redis/Postgres line, idempotency and recovery behaviour, how "unchanged evidence" is detected, what happens when a new version arrives mid-extraction, the correction model, poll vs stream, test scope, what to cut.
- Smaller choices with the same property: a column type, a status transition, an error shape, a retry count, a prompt structure, a domain term's name.

How to ask:

- Propose options with a recommendation and the tradeoff, then wait. Never build on an assumed answer, never pick a placeholder silently.
- If an unplanned decision appears mid-implementation, stop and ask before writing code that depends on it.
- Batch independent questions into one round.

Not decisions: mechanical consequences of an already-made decision (file names inside an agreed layout, formatter output, wiring that follows an agreed contract). When unsure, ask.

Record every decision as an ADR in `docs/adr/`. The README's "open decisions" section is built from them.

## Agent skills

### Issue tracker

Issues and tickets live in GitHub Issues on `KaviiSuri/lomi`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
