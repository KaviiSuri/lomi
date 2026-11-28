# API contracts

Settled in [#21](https://github.com/KaviiSuri/lomi/issues/21), shaped by what the Review UX prototype needs ([#25](https://github.com/KaviiSuri/lomi/issues/25)). Domain terms are in [GLOSSARY.md](../GLOSSARY.md). Every choice here is a two-way door: the web app is the only client.

## How the contract is built

- **Routes** live in `apps/api` and are written with `@hono/zod-openapi`. Each one is a `createRoute` with request and response Zod schemas, error responses included, so `c.json` is checked against the declared shape at compile time.
- **The web app** gets types through Hono RPC (`AppType` from `@lomi/api/rpc`, #11). `app.openapi(...)` chains like plain Hono, so the types flow.
- **Docs:** the spec is served at `/openapi.json` and the Scalar UI at `/docs`. Both are public. Trying an endpoint uses the session cookie from signing in.
- **Schemas:** the wire schemas live in `apps/api/src/contract/`. `@lomi/core` keeps its domain schemas, and the routes map one to the other. The wire shape uses decimal strings and Version numbers, where the domain uses Decimal and ids.
- **Paths** are the brief's, with no `/api` prefix.

## Auth

- better-auth with email and password and a cookie session, mounted on the api at `/auth/*`, using its Prisma adapter on the `User` table.
- One middleware requires a session on every route except `/health`, `/openapi.json`, `/docs` and `/auth/*`. Without one, it returns 401 `unauthenticated`.
- Sign-up is open. The seed creates the demo Reviewer.
- web (`:3000`) and api (`:3001`) are the same site on localhost, so a SameSite=Lax cookie works. CORS allows only the web origin, with credentials (already in the skeleton).

## Routes

`:id` in every `/documents/:id…` route accepts the Document's UUID or its `externalRef`. Versions are addressed by `number`.

| Route | Request | Success | Errors |
|---|---|---|---|
| `POST /documents` | multipart: `documentType`, `file`, optional `title` (defaults to the filename without `.pdf`), optional `externalRef` | 201 `DocumentSummary` | 400, 409 `external_ref_taken`, 413, 415 |
| `POST /documents/:id/versions` | multipart: `file`. Supersedes an in-flight Extraction of an earlier Version (ADR 0007). | 201 `DocumentSummary` | 400, 404, 413, 415 |
| `GET /documents` | query: `cursor`, `limit` (default 50, max 100). Newest first. | 200 `DocumentList` | 400 |
| `GET /documents/:id` | | 200 `VersionDetail` for the Current Version | 404 |
| `GET /documents/:id/versions/:number` | | 200 `VersionDetail` (`readOnly` unless current) | 404 |
| `GET /documents/:id/versions/:number/file` | | 200 `application/pdf`, served from upload time and cached as immutable | 404 |
| `GET /documents/:id/versions/:number/text` | | 200 `ParsedText` (text plus pages and items, for highlighting), cached as immutable | 404, plus 404 `parsed_text_not_ready` before parsing |
| `POST /documents/:id/versions/:number/extractions` | empty. Used by both Retry and Re-extract. | 201 `{ extraction: { sequence, status: "queued" } }` | 404, 409 `extraction_in_flight`, 409 `version_superseded` |
| `POST /values/:id/review` | `ReviewRequest` | 201 `{ value: Value, progress: Progress }` | 400, 404, 409 `value_superseded`, 409 `review_conflict` |
| `GET /documents/:id/progress` | | 200 `Progress` for the Current Version | 404 |
| `/auth/*` | better-auth's own handler | | |
| `GET /health` | | 200 or 503 (already in the skeleton) | |

`review_conflict` comes from the `[valueId, sequence]` unique: two Reviews on one Value at the same moment. The UI refetches on every 409.

## Shapes

```ts
type FieldType = "string" | "date" | "number" | "percent" | "money"
type ExtractionStatus = "queued" | "extracting" | "extracted" | "failed" | "superseded"

type Content =
  | { type: "string"; value: string }
  | { type: "date"; value: string }          // "2025-10-14", a calendar date
  | { type: "number"; value: string }        // decimal string, never a JS float
  | { type: "percent"; value: string }       // "4.2" means 4.2%
  | { type: "money"; amount: string; currency: string }   // ISO 4217

type Extracted =
  | { kind: "found"; content: Content; evidence: { text: string; spans: [number, number][] } }
  | { kind: "gap"; gapReason: string; rawContent: string | null }

type ReviewState =                            // the Review in effect
  | { status: "pending" }
  | { status: "approved"; carriedOverFrom: { versionNumber: number } | null }
  | { status: "corrected"; content: Content; note: string | null; carriedOverFrom: { versionNumber: number } | null }

type Reviewer = { id: string; name: string }

type Review =                                 // one entry in the Review History
  | { kind: "approval"; reviewer: Reviewer; createdAt: string; carriedFrom: { versionNumber: number } | null }
  | { kind: "correction"; content: Content; note: string | null; reviewer: Reviewer; createdAt: string; carriedFrom: { versionNumber: number } | null }

type Value = {
  id: string
  field: { key: string; type: FieldType }
  extracted: Extracted
  review: ReviewState
  history: Review[]                           // oldest first
  changedFrom: PreviousValue | null           // only when the Value changed and has a Previous Value
}

type PreviousValue = { versionNumber: number; extracted: Extracted; review: ReviewState; history: Review[] }

type Progress = { pending: number; approved: number; corrected: number; carriedOver: number; total: number }

type LatestExtraction = {
  status: ExtractionStatus
  errorCode: string | null
  message: string | null                      // plain English, for the strip
  retryable: boolean                          // true only on failed, on the Current Version
}

type VersionDetail = {
  document: { id: string; externalRef: string | null; title: string; documentType: string; versionCount: number }
  version: { number: number; filename: string; uploadedAt: string; readOnly: boolean }
  latestExtraction: LatestExtraction | null
  values: Value[] | null                      // null: no Current Extraction ("No values yet")
  progress: Progress
}

type DocumentSummary = {
  id: string
  externalRef: string | null
  title: string
  documentType: string
  currentVersionNumber: number
  versionCount: number
  status: ExtractionStatus                    // the Current Version's Latest Extraction
  failureMessage: string | null
  progress: Progress
}

type DocumentList = {
  documents: DocumentSummary[]
  nextCursor: string | null
  summary: { needsReview: number; failed: number; inFlight: number }   // over all documents, not the page
}

// POST /values/:id/review
type ReviewRequest = { kind: "approval" } | { kind: "correction"; content: Content; note?: string }

type ErrorBody = { error: { code: string; message: string; issues?: ZodIssue[] } }
```

- **Effective Value** is not sent. It is derived in one line: the Correction's content when the status is `corrected`, otherwise the found content, and nothing for an uncorrected Gap.
- **Progress** is all zeros while a Version has no Current Extraction.
- **A Correction** whose `content.type` differs from the Field's type gets a 400, and so does a money Correction without a currency.
- **Field labels** ("Due date") come from a code map next to the Field Set, not from the API.

## Errors

Every error body is `{ error: { code, message, issues? } }`. `code` is stable snake_case the UI can branch on. `message` is plain English, ready for a toast. `issues` holds Zod issues on a 400 only. A Hono `onError` and a `notFound` handler produce this shape for every route, and every route declares its error responses, so the RPC client sees them typed.

| Status | Codes |
|---|---|
| 400 | `invalid_request` |
| 401 | `unauthenticated` |
| 404 | `document_not_found`, `version_not_found`, `value_not_found`, `parsed_text_not_ready` |
| 409 | `extraction_in_flight`, `version_superseded`, `value_superseded`, `review_conflict`, `external_ref_taken` |
| 413 | `file_too_large` (over 20 MB) |
| 415 | `not_a_pdf` (bytes do not start with `%PDF-`) |
| 500 | `internal`, with a generic message and the detail only in the logs |

## Polling

The list and the open document poll every 2 s while any Extraction they show is queued or extracting, and stop otherwise (#6, through TanStack Query's `refetchInterval`).
