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

Frame every decision on two axes, and state both when asking:

- **Door**: one-way (hard to reverse; data shape and anything persisted are the usual one-way doors, since migrating data is the worst cost at scale) or two-way (cheap to change later; most code is).
- **Leverage** (impact over effort): high impact, low effort comes first; high impact, high effort depends on the effort; low impact, low effort is worth automating; low impact, high effort is not worth doing.

A two-way door with low impact needs no discussion now: make the obvious call, note it, and bring it up later only if it starts to matter.

Scale stance: build to work now, not for 10,000 documents. Avoid choices that 10,000 documents would force us to reverse, above all in the data model. Once the system works, automated tests and benchmarks decide which scale work is worth doing.

Not decisions: mechanical consequences of an already-made decision (file names inside an agreed layout, formatter output, wiring that follows an agreed contract). When unsure, ask.

Record a decision as an ADR in `docs/adr/` only when it is hard to reverse, surprising without context, and the result of a real trade-off (the `domain-modeling` rule). Every other decision is recorded on its wayfinder ticket. The README's "open decisions" section is built from both.

## Coding standards

### React

- All data fetching goes through TanStack Query. `useEffect` is banned; use hooks, query/mutation utilities, or derived state.
- Components are ordinary functions. A file may hold several; split a function when it gets too long or a part is reused, not to reach one component per file.
- Markup reads like a wireframe: the top-level component is a short list of named components, each defined lower in the same file. No pages of inline markup.
- Code reads like prose with progressive disclosure: small, explicitly named functions; the top of a file says what happens, the details sit below.
- Follow the project-installed `vercel-react-best-practices` and `vercel-composition-patterns` skills (composition over configuration props).

## Agent skills

### Issue tracker

Issues and tickets live in GitHub Issues on `KaviiSuri/lomi`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
