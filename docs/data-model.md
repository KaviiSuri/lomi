# Data model

The Postgres schema, settled in [#15](https://github.com/KaviiSuri/lomi/issues/15). Domain terms are in [GLOSSARY.md](../GLOSSARY.md). The decisions that are hard to reverse are [ADR 0001](adr/0001-values-belong-to-extractions.md), [ADR 0002](adr/0002-carry-over-copies-the-review.md) and [ADR 0003](adr/0003-evidence-offsets-into-one-parsed-text.md).

## Where each rule is enforced

- **Prisma schema:** foreign keys, `NOT NULL`, enums, uniques, and one partial unique index. Prisma generates all of these, and they hold no matter which code path writes.
- **Zod at the repository boundary:** everything else. Examples: a Found Value has content and Evidence while a Gap has neither, the content columns match the Field Type, and a failed Extraction has an error. No CHECK constraints or triggers. Prisma can't express them, so they would live in hand-edited migration SQL, outside the schema.
- **The repository port:** append-only. It has no update or delete for Reviews, for Values, or for Extractions once they are extracted or failed.

## Decisions

| Decision | Choice | Door |
|---|---|---|
| Client reference | `Document.externalRef`, nullable and unique. The seed sets it from the manifest and skips refs that already exist, and API routes accept it in place of the id (#21). | One-way (small) |
| Primary keys | UUIDv7. Version has a `number` per Document, and Extraction has a `sequence` per Version. | One-way |
| Document Type and Field Set | Document Type is a Prisma enum, and the Field Set is a code constant from `expected-fields.json`. Each Value stores `fieldKey` and `fieldType`. | Two-way |
| Value's tagged union | One `Value` table with `kind` (`found` or `gap`). Zod parses each row into a discriminated union. | One-way |
| Content | Typed columns shared by Value and Review: `textValue`, `dateValue` (`date`), `numberValue` (`Decimal`, used for number, percent and money), and `currency`. | One-way |
| Money | `numberValue` plus a required ISO 4217 `currency`, which the LLM supplies and a Correction must also supply. | One-way |
| Percent and date | `4.2%` is stored as `4.2`. Dates are calendar dates with no time zone. | One-way |
| Raw LLM content | `rawContent` keeps the LLM's string, so a "does not parse" Gap shows what failed. Carry-over compares the parsed content. | Two-way |
| Gap Reason | Plain text, per #17. | Two-way |
| Evidence | The text cut from the Parsed Text, plus `evidenceSpans`, a jsonb list of `[start, end)` offsets with one per occurrence (#17, ADR 0003). | One-way |
| PDF bytes | A `FileStorage` port with a local-disk adapter on a docker volume that the api and the worker both mount. The key is `versions/<versionId>.pdf`. Version stores `fileKey`, `filename`, `sizeBytes` and `sha256`. | Two-way |
| Parsed Text | A 1:1 `ParsedText` table: one string with pages joined by `"\n\n"`, plus `pages` jsonb holding the pdf.js items with their start offsets, and the parser and its version. The worker writes it once per Version, and later Extractions reuse it. | One-way (format) |
| Extraction transcript | A 1:1 `ExtractionTranscript` table holding the full request and the raw provider response, kept out of list queries. | Two-way |
| Extraction error | `errorCode` (stable text, listed in [extraction-coordination.md](extraction-coordination.md); #16 may refine the `llm_*` codes) plus `errorMessage`. | Two-way |
| Retry chain | `retryCount`: automatic Retries before this Extraction in its chain, 0 for an upload or a manual Retry. The cap of three Extractions in a row lives here, so it survives a Redis flush (#18, ADR 0004). | One-way |
| Current Version, Latest Extraction, Current Extraction | Derived from `number` and `sequence`, with no stored pointers. | Two-way |
| One Extraction in flight per Version | A partial unique on `versionId` where status is `queued` or `extracting`. | One-way |
| No duplicate Values | `@@unique([extractionId, fieldKey])`. | One-way |
| Carry-over | A copied Review row with `carriedFromReviewId`. Each Value stores `previousValueId` (ADR 0002). | One-way |
| Concurrent Reviews | `@@unique([valueId, sequence])`. Two simultaneous Reviews on one Value conflict instead of overwriting each other. | One-way |

## Prisma sketch

This is a sketch, not the migration. The package it lives in is #11's to decide, and so is the Prisma version (the npm `latest` tag is 8.0.0-rc, and the last stable release is 7.10.1). The better-auth tables (`User`, `Session`, `Account`, `Verification`) come from better-auth's Prisma generator and are not repeated here.

```prisma
generator client {
  provider        = "prisma-client"
  previewFeatures = ["partialIndexes"]
}

enum DocumentType {
  invoice
  lease
  market_report
}

enum FieldType {
  string
  date
  money
  number
  percent
}

enum ExtractionStatus {
  queued
  extracting
  extracted
  failed
  superseded
}

enum ValueKind {
  found
  gap
}

enum ReviewKind {
  approval
  correction
}

model Document {
  id           String       @id @default(uuid(7)) @db.Uuid
  title        String
  /// The client's own id for the Document, such as the fixture manifest's `doc-invoice-001` (#21).
  externalRef  String?      @unique
  documentType DocumentType
  createdAt    DateTime     @default(now()) @db.Timestamptz
  versions     Version[]

  @@index([createdAt])
}

model Version {
  id          String       @id @default(uuid(7)) @db.Uuid
  documentId  String       @db.Uuid
  document    Document     @relation(fields: [documentId], references: [id], onDelete: Restrict)
  number      Int
  fileKey     String
  filename    String
  sizeBytes   Int
  sha256      String
  createdAt   DateTime     @default(now()) @db.Timestamptz
  parsedText  ParsedText?
  extractions Extraction[]

  @@unique([documentId, number])
}

model ParsedText {
  versionId     String   @id @db.Uuid
  version       Version  @relation(fields: [versionId], references: [id], onDelete: Restrict)
  text          String
  /// Per page: size, start offset, font styles, and pdf.js items
  /// { str, start, transform, width, height, hasEOL }. Shape owned by a Zod schema.
  pages         Json
  parser        String
  parserVersion String
  createdAt     DateTime @default(now()) @db.Timestamptz
}

model Extraction {
  id           String                 @id @default(uuid(7)) @db.Uuid
  versionId    String                 @db.Uuid
  version      Version                @relation(fields: [versionId], references: [id], onDelete: Restrict)
  sequence     Int
  status       ExtractionStatus
  provider     String
  model        String
  promptVersion String
  retryCount   Int                    @default(0)
  errorCode    String?
  errorMessage String?
  inputTokens  Int?
  outputTokens Int?
  queuedAt     DateTime               @default(now()) @db.Timestamptz
  startedAt    DateTime?              @db.Timestamptz
  finishedAt   DateTime?              @db.Timestamptz
  transcript   ExtractionTranscript?
  values       Value[]

  @@unique([versionId, sequence])
  @@unique([versionId], map: "extraction_one_in_flight_per_version", where: raw("status IN ('queued', 'extracting')"))
}

model ExtractionTranscript {
  extractionId String     @id @db.Uuid
  extraction   Extraction @relation(fields: [extractionId], references: [id], onDelete: Restrict)
  request      Json
  response     Json
}

model Value {
  id              String     @id @default(uuid(7)) @db.Uuid
  extractionId    String     @db.Uuid
  extraction      Extraction @relation(fields: [extractionId], references: [id], onDelete: Restrict)
  fieldKey        String
  fieldType       FieldType
  kind            ValueKind
  rawContent      String?
  textValue       String?
  dateValue       DateTime?  @db.Date
  numberValue     Decimal?   @db.Decimal(19, 4)
  currency        String?    @db.Char(3)
  evidence        String?
  /// [[start, end), ...] in UTF-16 code units into the Version's Parsed Text (ADR 0003).
  evidenceSpans   Json?
  gapReason       String?
  previousValueId String?    @db.Uuid
  previousValue   Value?     @relation("PreviousValue", fields: [previousValueId], references: [id], onDelete: Restrict)
  nextValues      Value[]    @relation("PreviousValue")
  reviews         Review[]

  @@unique([extractionId, fieldKey])
  @@index([previousValueId])
}

model Review {
  id                  String     @id @default(uuid(7)) @db.Uuid
  valueId             String     @db.Uuid
  value               Value      @relation(fields: [valueId], references: [id], onDelete: Restrict)
  sequence            Int
  kind                ReviewKind
  reviewerId          String
  reviewer            User       @relation(fields: [reviewerId], references: [id], onDelete: Restrict)
  textValue           String?
  dateValue           DateTime?  @db.Date
  numberValue         Decimal?   @db.Decimal(19, 4)
  currency            String?    @db.Char(3)
  note                String?
  carriedFromReviewId String?    @db.Uuid
  carriedFrom         Review?    @relation("CarriedFrom", fields: [carriedFromReviewId], references: [id], onDelete: Restrict)
  carriedTo           Review[]   @relation("CarriedFrom")
  createdAt           DateTime   @default(now()) @db.Timestamptz

  @@unique([valueId, sequence])
  @@index([reviewerId])
  @@index([carriedFromReviewId])
}
```

## Known queries

- **Document list:** documents by `createdAt`, each with its Current Version (`@@unique([documentId, number])`), that Version's Latest Extraction (`@@unique([versionId, sequence])`), and Review Progress over the Current Extraction's Values. The Review in effect for each Value is its highest `sequence` (`@@unique([valueId, sequence])`).
- **Document detail:** the Current Extraction's Values with their Review History, each changed Value's Previous Value through `previousValueId` along with that Value's Reviews, and the Version's `ParsedText` for highlighting.
- **History:** every Version, Extraction, Value and Review stays queryable. Nothing is updated or deleted.

## Handed on

- **#18:** settled in [extraction-coordination.md](extraction-coordination.md) and ADR 0004: the `errorCode` list, `retryCount`, and the partial unique as the guard against a duplicate in-flight Extraction.
- **#16:** the `errorCode` list for LLM and parse failures, what goes into `request` and `response`, and `promptVersion`.
- **#19:** the carry-over rule. It compares parsed content and Evidence, and it writes the copied Review rows described in ADR 0002.
- **#20:** settled in ADR 0007. A new Version supersedes an earlier Version's in-flight Extraction, so `ExtractionStatus` gains `superseded`. No other schema change.
- **#11:** where the schema and the `FileStorage` port live, and which Prisma version to pin.
