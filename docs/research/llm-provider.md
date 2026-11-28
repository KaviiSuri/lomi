# Research: LLM provider and model for field extraction

- Date: 2026-11-28 (all web sources accessed on this date)
- Issue: #13
- Question: Through the Vercel AI SDK with Zod structured output, which provider and model should extract fields from these documents? Compare OpenAI and Gemini and note Anthropic: structured-output reliability with the AI SDK, verbatim quoting fidelity, cost per fixture, and whether sending the PDF itself vs parsed text matters, given evidence must match the parsed text verbatim.
- Status: facts only. No decision is made here. No live LLM calls were made (no API keys in this environment), so reliability and quoting fidelity rest on documentation and source code, not measurement.

## TL;DR

1. **The AI SDK is at v7 (`ai@7.0.184` is `latest` on npm).** `generateObject` is marked `@deprecated Use generateText with an output setting instead` (deprecated since 6.0.0). The current API is `generateText({ output: Output.object({ schema }) })`.
2. **All three providers now get native, schema-constrained JSON from the AI SDK by default.** None falls back to prompting for our schema shape. OpenAI (`@ai-sdk/openai@4.0.125`) uses Responses API `text.format: json_schema` with `strict: true`. Google (`@ai-sdk/google@4.0.128`) sends `responseJsonSchema`, which is real JSON Schema, not the old OpenAPI subset. Anthropic (`@ai-sdk/anthropic@4.0.111`) uses native `output_config.format` for Claude Haiku 5.5 and Sonnet 5.5. It falls back to a forced `json` tool only for recursive schemas, open objects, or more than 10 optional properties.
3. **One Zod shape works on all three:** `{ fields: [{ field: enum, value: string|null, evidence: string|null, reason: string|null }] }` with `.nullable()` and no `.optional()`. The AI SDK emits it with every property required and `additionalProperties: false`, which is what OpenAI strict mode and Anthropic need.
4. **Our parsed text is plain ASCII with single spaces, but the PDFs are not.** The fixture PDFs pad columns with runs of spaces (`Total Due:      $5,230.29`). Both pdf.js-based parsers (unpdf, pdf-parse) collapse those runs to one space. Line breaks fall mid-phrase (`twenty-four (24)\nmonths`, `Harborview\nResidential LP`). A quote copied from the PDF's own text layer, or a "natural" one-line quote, fails an exact `includes()` check against our text.
5. **All three providers read a PDF through their own text extraction plus page images.** OpenAI, Gemini and Anthropic each document both a text layer and page images. Their extracted text is not our parser's text, so sending the PDF gives quotes drawn from a different string than the one we validate against. Sending our stored parsed text removes that mismatch.
6. **Cost is negligible for every candidate.** A full 4-document cycle costs about $0.0006 to $0.06 depending on model and reasoning tokens, against a stated budget of "well under a dollar". Cost does not separate the candidates.
7. **Only Anthropic has a quoting feature that guarantees exact source text, and it cannot be combined with structured outputs.** Anthropic citations return `cited_text` taken directly from the document, but the API returns a 400 error if you use citations together with `output_config.format`. OpenAI and Gemini document no verbatim-quote guarantee for inline documents.
8. **Determinism is weak everywhere.** `seed` is dropped with a warning by the OpenAI Responses and Anthropic providers. Gemini passes it through. GPT-6 models accept `temperature` only at reasoning effort `none`. The installed Anthropic provider drops `temperature` for Haiku 5.5 and Sonnet 5.5.

## 1. AI SDK version and how structured output works now

- `npm view ai dist-tags` returns `latest: '7.0.184'` (there is also `ai-v6: '6.0.339'`).
- In `ai@7.0.184`, `node_modules/ai/dist/index-D1zb0Eh5.d.ts:9588` declares `generateObject` with `@deprecated Use generateText with an output setting instead.` `streamObject` (line 10014) says `Use streamText with an output setting instead.` `ai/CHANGELOG.md` records `614599a: chore(ai): deprecate generateObject and streamObject` under `## 6.0.0`. Both functions are still exported.
- The docs say "Use `generateText` with `Output.object()` to generate structured data from a prompt" ([ai-sdk.dev, Generating structured data](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)). The v7 migration guide removes the old `experimental_output` option: "Replace all remaining usages with `output`" ([migration guide 7.0](https://ai-sdk.dev/docs/migration-guides/migration-guide-7-0)).
- How it works (source `ai/dist/index.js` ~lines 970-1010):
  1. `Output.object({ schema })` turns the Zod schema into JSON Schema and sends `responseFormat: { type: "json", schema, name?, description? }` to the provider.
  2. When the response comes back, the SDK runs `safeParseJSON` and then validates against the full Zod schema.
  3. If parsing fails it throws `NoObjectGeneratedError` ("could not parse the response"). If validation fails it throws `NoObjectGeneratedError` ("response did not match schema"). In both cases the error carries `text`, `response`, `usage` and `cause`.
  4. Docs: `result.response.body` exposes the raw provider response. That matters for "store the raw LLM response" ([same page](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)).
- What each provider package does with `responseFormat` (all read from installed source):

| Package@version | Default model API | What is sent for `Output.object` | Source |
|---|---|---|---|
| `@ai-sdk/openai@4.0.125` | Responses API (`openai(id)` calls `createResponsesModel`) | `text.format = { type: "json_schema", strict: strictJsonSchema ?? true, name: "response", schema }`. The schema first goes through `normalizeOpenAIJsonSchema`, which strips `propertyNames` and lookaround regex with a warning. | `dist/index.js:13551-13553`, `9372-9406`, `3372-3412` |
| `@ai-sdk/google@4.0.128` | Gemini `generateContent` | `generationConfig.responseMimeType = "application/json"` and `responseJsonSchema = sanitizeResponseJsonSchema(schema)`, which only rewrites `const` to a one-value `enum`. Can be turned off with `providerOptions.google.structuredOutputs: false`. The Batch API path throws if a schema is present, because batch "does not reliably enforce JSON schemas". | `dist/index.js:3336-3337`, `1116-1140`, `4829-4831` |
| `@ai-sdk/anthropic@4.0.111` | Messages API | `structuredOutputMode` defaults to `"auto"`. Native `output_config.format = { type: "json_schema", schema: sanitizeJsonSchema(schema) }` is used when the model row has `nativeStructuredOutput: true` and `supportsNativeStructuredOutputSchema(schema)` holds. That check rejects circular refs, open objects, and more than `MAX_OPTIONAL_PROPERTIES = 10` optional properties. Otherwise the provider adds a forced tool named `json`. `claude-haiku-5-5` and `claude-sonnet-5-5` both have `nativeStructuredOutput: true`. | `dist/index.js:4862-4880`, `5053-5063`, `4500-4530`, `236-305` |

- The Google provider changed schema handling in `@ai-sdk/google` 4.0.70 (`2a32459: fix(google): preserve JSON Schema instead of converting to OpenAPI schema`, in `google/CHANGELOG.md`). Older tracker items about the OpenAPI-subset converter therefore describe old versions:
  - [vercel/ai#6494](https://github.com/vercel/ai/issues/6494), now closed.
  - [PR #18325](https://github.com/vercel/ai/pull/18325), closed unmerged on 2026-09-15 as orphaned.
  - Unions, records and nullable types were the pain points under the old converter.
  - A [Vercel community thread](https://community.vercel.com/t/ai-gateway-rejects-nullable-gemini-tool-schemas-on-vertex/50704) reports nullable *tool* schemas rejected on Vertex via AI Gateway. That is a different path (tools, Gateway, Vertex), and I did not verify whether it affects `responseJsonSchema`.

## 2. Zod schema limitations per provider

The schema the AI SDK actually emits for a realistic extraction shape, generated with `ai.zodSchema()` and `zod@4.6.7`:

```json
{"type":"object","properties":{"fields":{"type":"array","items":{"type":"object","properties":{"field":{"type":"string","enum":["invoice_number","issue_date","due_date","vendor_name","total_amount"]},"value":{"description":"...","type":["string","null"]},"evidence":{"description":"...","type":["string","null"]},"reason":{"description":"...","type":["string","null"]}},"required":["field","value","evidence","reason"],"additionalProperties":false}}},"required":["fields"],"additionalProperties":false}
```

- **OpenAI strict mode.**
  - "all fields or function parameters must be specified as `required`".
  - "we require developers to set `additionalProperties: false`".
  - "it is possible to emulate an optional parameter by using a union type with `null`".
  - `allOf`, `not`, `if/then/else` and similar keywords are unsupported.
  - Limits are 5000 properties, 10 nesting levels and 1000 enum values ([OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)).
  - The AI SDK docs say "optional schema properties are not supported... change Zod `.nullish()` and `.optional()` to `.nullable()`" ([ai-sdk.dev OpenAI provider](https://ai-sdk.dev/providers/ai-sdk-providers/openai)).
  - A refusal "does not necessarily follow the schema". The SDK would surface that as `NoObjectGeneratedError`.
  - The schema above is compliant.
- **Gemini.**
  - The docs say Gemini structured output "supports a subset of the" JSON Schema specification.
  - Supported: `type` arrays including `null`, `anyOf`, `enum`, `required`, `additionalProperties`, `format` (date, date-time, time), `minimum`/`maximum`, and `minItems`/`maxItems`.
  - "`minLength` and `maxLength` are not enforced during constrained decoding and are ignored by the server."
  - Schemas that exceed internal state, branching or depth limits get `400 INVALID_ARGUMENT`.
  - The docs advise "Mark properties as `required` where possible and allow `null` values" and "always validate values in your application" ([Gemini structured output](https://aistudio.google.com/docs/structured-output)).
  - Caveat: that page describes the Interactions API `response_format`. The AI SDK uses `generateContent` with `responseJsonSchema`. I assume the same JSON Schema subset applies but did not find a page that states it for `generateContent`.
  - The schema above uses only supported keywords.
- **Anthropic.**
  - Native structured outputs are stable (`status: stable`, no beta header) for current models including `claude-haiku-5-5` and `claude-sonnet-5-5`.
  - The docs promise "Structured outputs guarantee schema-compliant responses through constrained decoding".
  - Requirements: `additionalProperties` must be `false` on objects. `oneOf`, `not`, recursive schemas, numeric constraints, `minLength`/`maxLength`, and `minItems` other than 0 or 1 are unsupported. An unsupported feature returns a 400 error.
  - The first request with a new schema has extra compile latency, and the compiled grammar is cached for 24 hours ([Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)).
  - The AI SDK's `sanitizeJsonSchema` moves constraint keywords (`minLength`, `pattern` and others) into descriptions before sending (`anthropic/dist/index.js:4335-4372`). The full Zod schema still validates the result on our side.
  - The schema above has 0 optional properties and no open objects, so it takes the native path.
- **Shapes that would cause trouble:**
  - `.optional()`: breaks OpenAI strict mode, and more than 10 of them pushes Anthropic to the tool fallback.
  - `z.record` or free-form objects: on Anthropic native these become `additionalProperties: false`, so "the model can only return `{}`", per the source comment at `anthropic/dist/index.js:4522-4528`.
  - Zod `.min()`/`.max()` on strings: not enforced by Gemini or Anthropic decoding, only checked afterwards by Zod.
  - A per-type `field` enum, a fixed array, or one object with a key per field all fit within every provider's rules.

## 3. Verbatim quoting fidelity

- **No provider documents a guarantee that a model-written string field is an exact copy of input text.** Constrained decoding guarantees JSON shape only. Exactness has to come from our validation, which the brief already requires.
- **Anthropic citations** come closest to a guarantee, but with three limits:
  - "citations are guaranteed to contain valid pointers to the provided documents", and `cited_text` "does not count toward your output tokens".
  - Plain text and PDF documents "are automatically chunked into sentences". For PDFs, "The API extracts text as described in PDF support". "Claude can't cite images" ([Anthropic citations](https://platform.claude.com/docs/en/build-with-claude/citations)).
  - Blocking constraint: "Citations cannot be used together with structured outputs. If you enable citations on any user-provided document ... and also include the `output_config.format` parameter ..., the API returns a 400 error" (same page).
  - Through the AI SDK: a file part with `providerOptions.anthropic.citations.enabled` becomes a `document` block with `citations: { enabled: true }`. This works for `text/plain` parts (so our own parsed text) and for PDFs (`anthropic/dist/index.js:3440-3500`).
  - Citations come back as `source` parts with `providerMetadata.anthropic.citedText` and `startCharIndex`/`endCharIndex` (text documents) or page numbers (PDFs) (`anthropic/dist/index.js:4642-4680`, `932-960`).
  - Using citations would therefore mean dropping `Output.object` for that call, or making two calls. For a text document, `cited_text` would be a sentence-level chunk of our own text, not a minimal phrase.
- **OpenAI:** I found no documented verbatim-quote feature for inline documents.
- **Gemini:** I found no documented verbatim-quote feature for inline documents. "Grounding" in Gemini docs is about Search and File Search, not inline-document quoting. I did not verify whether File Search grounding metadata is exposed through `@ai-sdk/google`.
- **Implication (fact, not recommendation):** with any provider, quote fidelity rests on the prompt plus our verbatim check. The measured whitespace facts in section "Local measurements" decide how often an honest quote fails that check.

## 4. PDF input vs parsed text

| Provider | What the provider does with a PDF | Token cost per page (documented) | Source |
|---|---|---|---|
| OpenAI (Responses) | Extracts text and page images. Text extraction is always included, and images go to vision models. `detail` defaults to `high` for GPT-5.6 and later, `low` for earlier models. | No per-page formula is given, only "can increase token usage". | [OpenAI PDF files](https://developers.openai.com/api/docs/guides/pdf-files) |
| Gemini | By default "embedded PDF text is extracted alongside page images at no extra token charge". | Gemini 3 and 4: about 280 / 560 (default) / 1,120 per page by `resolution`. Gemini 2.5: 258 per page. Billed at the image rate. | [Gemini document processing](https://aistudio.google.com/docs/document-processing), [pricing](https://aistudio.google.com/docs/pricing) |
| Anthropic | "converts each page of the document into an image" and "extracts the text from each page and provides it alongside that page's image". | Text: "typically uses 1,500-3,000 tokens" per page. Image: at most 1,568 visual tokens per page. | [Anthropic PDF support](https://platform.claude.com/docs/en/build-with-claude/pdf-support) |

AI SDK transport, all inline base64:
- OpenAI: `input_file` with `file_data: data:application/pdf;base64,...` (`openai/dist/index.js:7600-7630`).
- Google: `inlineData` (`google/dist/index.js:645`).
- Anthropic: a `document` block with `source.type: base64`, plus the `pdfs-2024-09-25` beta header (`anthropic/dist/index.js:3466-3480`).

What this means for the verbatim rule (facts from the measurements below):
- If the model reads the PDF, it reads the provider's text extraction and a page image. Neither is our stored parsed text.
- The fixture PDFs contain column-padding runs of spaces that our parsers collapse. A model quoting the provider's text layer could reproduce those runs. I could not observe what any provider's extractor emits for these files.
- The model may also normalise line breaks into spaces, which breaks exact matching against our text either way.
- If we send our stored parsed text, the only string in the prompt is the string we validate against. Remaining mismatches are then model copying errors (for example, turning `\n` into a space), not extractor differences.
- On these fixtures, sending the PDF adds no information. They are Courier text, with no images, tables or scans.

## 5. Cost per fixture

Input tokens measured with `gpt-tokenizer@4.1.2` `o200k_base` (the OpenAI tokenizer). Each count covers document text inside `<document>` tags, a roughly 155-token system prompt, and the JSON schema (counted as input, which is conservative).

| Fixture | Doc text tokens | Total input tokens (prompt + doc + schema) | Sample output JSON tokens |
|---|---|---|---|
| invoice-001 | 250 | 572 | 170 |
| invoice-001.v2 | 282 | 604 | 170 |
| lease-excerpt-001 | 275 | 603 | 173 |
| market-report-excerpt-001 | 271 | 626 | 215 |

Assumptions:
- Output is the sample JSON plus 50 tokens.
- The "with reasoning" column adds 1,000 hidden reasoning/thinking tokens per fixture, billed as output.
- Gemini token counts are assumed equal to o200k. That is an estimate; not verified.
- Anthropic counts are multiplied by 1.3, because Claude 4.7 and later models use a tokenizer that "produces approximately 30% more tokens". That is also an estimate.

Prices are Standard tier, USD per 1M tokens, from [OpenAI pricing](https://developers.openai.com/api/docs/pricing), [Gemini pricing](https://aistudio.google.com/docs/pricing) and [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing).

| Model | Input / Output $ per 1M | $/fixture (no reasoning) | $/fixture (+1k reasoning) | $/cycle of 4 (no reasoning) | $/cycle (+1k reasoning) |
|---|---|---|---|---|---|
| OpenAI gpt-6-luna | $0.10 / $0.50 | $0.00018 | $0.00068 | $0.0007 | $0.0027 |
| OpenAI gpt-5.6-luna | $0.20 / $1.20 | $0.00040 | $0.00160 | $0.0016 | $0.0064 |
| OpenAI gpt-5.4-mini | $0.75 / $4.50 | $0.00149 | $0.00599 | $0.0060 | $0.0240 |
| OpenAI gpt-6.1-terra | $1.00 / $5.00 | $0.00176 | $0.00676 | $0.0070 | $0.0270 |
| Google gemini-2.5-flash-lite | $0.10 / $0.40 | $0.00015 | $0.00055 | $0.0006 | $0.0022 |
| Google gemini-3.1-flash-lite | $0.25 / $1.50 | $0.00050 | $0.00200 | $0.0020 | $0.0080 |
| Google gemini-3.5-flash-lite | $0.30 / $2.50 | $0.00076 | $0.00326 | $0.0030 | $0.0130 |
| Google gemini-3.8-flash (price until 2026-12-31; doubles to $1.50/$7.50 on 2027-01-01) | $0.75 / $3.75 | $0.00132 | $0.00507 | $0.0053 | $0.0203 |
| Google gemini-4-hydrogen | $1.50 / $7.50 | $0.00264 | $0.01014 | $0.0106 | $0.0406 |
| Anthropic claude-haiku-5-5 (prompts up to 100k) | $0.10 / $0.50 | $0.00023 | $0.00073 | $0.0009 | $0.0029 |
| Anthropic claude-sonnet-5-5 | $2.00 / $10.00 | $0.00458 | $0.01458 | $0.0183 | $0.0583 |

Notes:
- **PDF input adds very little.** Sending the PDF instead adds about 560 tokens per page on Gemini 3 and 4, and up to 1,568 image tokens plus text on Anthropic. That is under $0.0002 per fixture on the cheap models.
- **Reasoning defaults drive the variance.**
  - Gemini 4 Hydrogen "defaults to `high`" thinking ([ai-sdk.dev Google provider](https://ai-sdk.dev/providers/ai-sdk-providers/google-generative-ai)).
  - Gemini 3.5 Flash-Lite defaults to `minimal` ([Gemini 3 / 4 guide](https://aistudio.google.com/docs/gemini-3)).
  - I did not verify OpenAI's default reasoning effort for gpt-6-luna.
- **Model availability:**
  - `gemini-2.5-flash` is deprecated and routes to `gemini-3.5-flash-lite` on 2026-12-01.
  - `gemini-2.5-flash-lite` is "served until further notice", but new projects are pointed to Gemini 4 Hydrogen or 3.5 Flash-Lite ([Gemini models](https://aistudio.google.com/docs/models)).
  - `gemini-3.5-flash` and `gemini-3.7-flash` are in the AI SDK's model list but not on Google's models page.

## 6. Rate limits and free tier (reviewer running `docker compose up`)

- **Gemini has a free tier on the Flash and Flash-Lite models** (3.8/3.6 Flash, 3.5/3.1/2.5 Flash-Lite, 4 Hydrogen). Gemini 4 Carbon, Argon and Neon and 3.1 Pro have no free tier ([pricing](https://aistudio.google.com/docs/pricing)). Free-tier access needs no billing ([rate limits](https://aistudio.google.com/docs/rate-limits)). That page gives no per-model free RPM/TPM/RPD for Flash models and points to AI Studio instead.
- **Free-tier data terms:**
  - "Google uses the content you submit to the Services and any generated responses to provide, improve, and develop".
  - "human reviewers may read, annotate, and process your API input and output".
  - "Do not submit sensitive, confidential, or personal information to the Unpaid Services".
  - In the EEA, Switzerland and the UK, the Paid Services data terms apply to all use ([Gemini API terms](https://aistudio.google.com/docs/terms)).
  - The fixtures are synthetic, but the terms matter if real documents are ever used.
- **OpenAI:** I did not verify any free API tier.
- **Anthropic:** "New users receive free credits to test the API" ([Anthropic pricing FAQ](https://platform.claude.com/docs/en/about-claude/pricing)).
- Whichever provider is used, a reviewer needs their own key for that provider. A provider-agnostic adapter could read whichever key is present, but that is a design choice for Kavii.

## 7. Determinism knobs via the AI SDK

| Provider | `temperature` | `seed` | Source |
|---|---|---|---|
| OpenAI Responses | Model table gates it. GPT-6 family: `temperature: false` (for example `gpt-6.2-astra`) or "Only when reasoning effort is none" (for example `gpt-6-luna`, `gpt-6.1-terra`). Docs: "GPT-6 and later models do not support `temperature`... The provider removes these settings and returns a warning." | Dropped with an `unsupported` warning. | `openai/dist/index.js:336-520`, `9233-9236`; [ai-sdk.dev OpenAI](https://ai-sdk.dev/providers/ai-sdk-providers/openai) |
| Google | Passed through in `generationConfig.temperature`. | Passed through in `generationConfig.seed`. I did not verify whether Gemini honours `seed` deterministically. | `google/dist/index.js:3328-3336` |
| Anthropic | `rejectsSamplingParameters = sampling.temperature !== true`. Haiku 5.5 and Sonnet 5.5 have `sampling: onlyWithoutThinking`, so this provider version drops `temperature` with a warning for them. Haiku 4.5 has `sampling: true`. | Dropped with an `unsupported` warning. | `anthropic/dist/index.js:182`, `284-305`, `915-921`, `4776-4845` |

Without a seed, re-extraction of the same version can produce different values or quotes. That interacts with the brief's idempotency and "unchanged evidence" rules, but only Kavii can decide how.

## Local measurements

Environment: Node v24.22.2. Packages installed into `$TMPDIR/llm-research/pkgs` with `--ignore-scripts`. Scripts lived in a separate `$TMPDIR/llm-research/scripts` and received package paths as arguments.

```sh
npm install --cache $TMPDIR/llm-research/npmcache --ignore-scripts ai @ai-sdk/openai @ai-sdk/google @ai-sdk/anthropic zod unpdf pdf-parse pdfjs-dist gpt-tokenizer
# installed: ai@7.0.184 @ai-sdk/openai@4.0.125 @ai-sdk/google@4.0.128 @ai-sdk/anthropic@4.0.111
#            zod@4.6.7 unpdf@2.2.3 pdf-parse@2.4.5 pdfjs-dist@6.5.438 gpt-tokenizer@4.1.2
node parse2.mjs unpdf    <pkgs> <fixtures/documents> <out>
node parse2.mjs pdfparse <pkgs> <fixtures/documents> <out>
```

**Note on running the parsers:** unpdf and pdf-parse cannot run in the same Node process. pdf-parse failed with `The API version "5.4.296" does not match the Worker version "6.5.438"`, because each bundles a different pdf.js. I ran them in separate processes.

**What the fixtures are.** All four PDFs are tiny (1.6 to 1.8 KB), single page, standard Type1 font `/Courier` with WinAnsiEncoding. They are generated text with no images. The decompressed content stream of `invoice-001.pdf` shows one `Tj` per line, with column padding:

```
BT 31.18 526.80 Td (Description                              Qty     Unit Price      Amount) Tj ET
BT 31.18 498.45 Td (Standing desk, model SD-400               4        $589.00    $2,356.00) Tj ET
BT 31.18 399.24 Td (                                              Total Due:      $5,230.29) Tj ET
```

**What the parsers output (unpdf; pdf-parse is identical except it appends `\n\n-- 1 of 1 --\n\n`).** Excerpt of `invoice-001`:

```
13  Description Qty Unit Price Amount
15  Standing desk, model SD-400 4 $589.00 $2,356.00
20  Subtotal: $4,815.00
22  Total Due: $5,230.29
```

Excerpt of `lease-excerpt-001`:

```
3  1. PARTIES. This Lease Agreement is entered into between Harborview
4  Residential LP ("Landlord") and Dana Okafor ("Tenant").
5  2. TERM. The initial term of this Lease shall be twenty-four (24)
6  months, commencing on March 1, 2025 and ending on February 28, 2027,
```

Character analysis, all four files, unpdf output:
- No non-ASCII characters. There is no NBSP, em dash, curly quote or ligature.
- No tabs, no double spaces, no trailing spaces.
- Single `\n` between lines, and no blank lines even where the PDF has vertical gaps.
- pdf.js itself emits the padding runs as separate `" "` items (`getTextContent` shows `{"str":"Description"},{"str":" "},{"str":"Qty"}`). Both parsers are pdf.js-based, so their agreement is not independent evidence. No non-pdf.js extractor (pdftotext, mutool, pypdf) was available to compare.
- Note: `documents.json` titles contain an em dash (`Invoice — Meridian Office Supplies`), but that is metadata, not document text.

**Exact vs whitespace-normalised matching** against our parsed text (`match.mjs`):

```
"Total Due: $5,230.29"           exact=true  wsNormalized=true  (as in our parsed text)
"Total Due:      $5,230.29"      exact=false wsNormalized=true  (as in the PDF content stream)
"twenty-four (24) months"        exact=false wsNormalized=true  (natural quote; parsed text breaks after "(24)")
"twenty-four (24)\nmonths"       exact=true  wsNormalized=true  (quote preserving the line break)
"monthly rent of $2,350.00"      exact=true  wsNormalized=true
"Harborview Residential LP"      exact=false wsNormalized=true  (name split across a line break)
"year-over-year increase of 3.8%" exact=true wsNormalized=true
median household income mentioned in market report: false
```

Other facts from the fixtures that bear on extraction:
- `median_household_income` is in `expected-fields.json` for `market_report`, but no median, household or income text appears in the market report. That field should come out as a gap with a reason. It is a built-in test of "never a guess".
- `term_months` has evidence `twenty-four (24)\nmonths` across a line break. `tenant_name` ("Dana Okafor") sits on one line. Landlord's name spans lines.
- Dates appear as `2025-09-14` (invoice) and `March 1, 2025` (lease). Money appears as `$5,230.29`. Percent appears as `4.2%`. The model must therefore normalise the value, while the evidence stays raw.
- In v2 of the invoice, the expected fields that changed are `due_date` (2025-11-13) and `total_amount` ($6,126.45). Seven of v1's 25 lines changed (title, due date, payment terms, chair line, subtotal, tax, total) and two lines were added after the total, so 18 of v1's lines are unchanged in v2. Lines after the total shift by 2.

**Token counts:** see section 5. The tokenizer was `gpt-tokenizer` `o200k_base`.

**Live provider calls:** none. `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` and `ANTHROPIC_API_KEY` are unset. Live extraction runs were not possible, so no reliability, latency or quote-fidelity numbers here come from measurement.

## Comparison table

| Provider / model (cheap; mid) | Structured-output mechanism via AI SDK | Schema caveats for our shape | PDF input handling | $/fixture (no reasoning to +1k reasoning) | $/cycle (4 docs) |
|---|---|---|---|---|---|
| OpenAI gpt-6-luna; gpt-6.1-terra | Responses `text.format` `json_schema`, `strict: true` by default | All properties required, `additionalProperties: false`, nullable via `type: [.., "null"]`, no `.optional()`/`.nullish()` | Text extraction plus page images; per-page tokens undocumented | luna $0.00018 to $0.00068; terra $0.0018 to $0.0068 | luna $0.0007 to $0.0027; terra $0.007 to $0.027 |
| Google gemini-3.5-flash-lite (or 3.1-flash-lite / 2.5-flash-lite); gemini-3.8-flash | `responseMimeType: application/json` plus `responseJsonSchema` (JSON Schema subset) | `minLength`/`maxLength` ignored; very large or deep schemas may 400; batch rejects schemas | Embedded text plus page images; about 560 tokens per page (3/4), 258 (2.5) | 3.5-FL $0.00076 to $0.0033; 3.8-F $0.0013 to $0.0051 | 3.5-FL $0.003 to $0.013; 3.8-F $0.005 to $0.020 |
| Anthropic claude-haiku-5-5; claude-sonnet-5-5 | Native `output_config.format` (auto mode); `json` tool fallback only for recursive/open/more than 10 optional | `additionalProperties: false` required; no `oneOf`; constraints moved to descriptions; citations cannot be combined with it (400) | Page images plus extracted text; 1,500 to 3,000 text tokens plus up to 1,568 image tokens per page | haiku $0.00023 to $0.00073; sonnet $0.0046 to $0.015 | haiku $0.0009 to $0.0029; sonnet $0.018 to $0.058 |

## Could not verify

- Any live behaviour: schema-valid output rate, refusals, latency, and whether models copy quotes exactly (including `\n`) from our text. No API keys.
- What each provider's PDF text extractor emits for these fixtures, in particular whether it keeps the Courier column-padding spaces. This is not documented, and it can only be observed with a live call.
- That Gemini `generateContent` `responseJsonSchema` follows exactly the JSON Schema subset documented on the structured-output page, which describes the Interactions API.
- Whether Gemini honours `seed` for repeatable output. OpenAI's default reasoning effort for `gpt-6-luna`.
- Gemini and Anthropic token counts. Both are estimates from o200k (×1.3 for Anthropic). Neither was checked with the providers' token-count endpoints.
- OpenAI per-page PDF token cost (undocumented) and whether OpenAI has any free API tier.
- Per-model free-tier RPM/TPM/RPD for Gemini Flash models (not on the rate-limits page).
- Status of `gemini-3.5-flash` and `gemini-3.7-flash`. They are in the SDK list but not on Google's models page.
- Whether Anthropic citations can coexist with the forced-`json`-tool fallback. Docs only state the conflict with `output_config.format`.
- Whether the nullable-schema rejection reported for Vertex tools via AI Gateway affects direct `@ai-sdk/google` `responseJsonSchema` calls.

## Recommendation (for Kavii to decide)

**Recommendation:** Send our stored parsed text, not the PDF, as the only document content in the prompt. Use a cheap model with native structured output behind the AI SDK adapter: `gemini-3.5-flash-lite` if you want Gemini, `gpt-6-luna` or `claude-haiku-5-5` as equal-cost alternatives. Keep the Zod schema all-required with `.nullable()` so it runs unchanged on all three.

**Tradeoff and door type:**
- **Provider and model is a two-way door.** The schema shape works on all three providers, the AI SDK abstracts the call, and the cost difference is fractions of a cent per cycle. Switching is a config change plus re-running fixtures, so the leverage of agonising over it is low.
- **Text vs PDF input is the harder-to-reverse part, and the higher-leverage one.** It sets which string quotes are drawn from. That string must be the stored parsed text that evidence validation, the review UI's quote highlighting, and the "unchanged evidence" carry-over all compare against.
  - **Text input:** model, validator and UI all see one string, for near-zero effort.
  - **What you lose:** layout cues from page images. These fixtures do not need them.
  - **PDF input:** you would be validating quotes from the provider's extraction against our parser's extraction, with known whitespace divergence in these exact files.
- **A related decision this research surfaces, but does not make:** whether "verbatim" means byte-exact or whitespace-normalised. Three of the seven test quotes failed exact matching only because of line breaks (two) or PDF column padding (one).
