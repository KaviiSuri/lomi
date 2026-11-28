# PDF parsing library and text positions for quote highlighting

Date: 2026-11-28
Issue: GitHub #12

## Question

Which Node PDF library should parse the documents, and can it give text positions (page, bounding boxes) so an evidence quote can be highlighted in the PDF? Is quote-to-region highlighting a solved problem (pdf.js text layer, react-pdf, react-pdf-highlighter and its fork, @react-pdf-viewer), or would we build it?

Candidates measured: unpdf, pdfjs-dist, pdf-parse (v1 and the v2 rewrite), pdf2json, mupdf (mupdf.js), pdf.js-extract.

## TL;DR

- Every fixture is a one-page, 612 x 792 pt PDF that uses only the standard Type1 font `Courier` with WinAnsiEncoding and pure ASCII text. The invoice table is laid out with runs of literal spaces inside single `Tj` strings (for example `(Total Due:      $5,230.29)`). Measured by inflating the content streams.
- The pdf.js family (pdfjs-dist 6.5.438, unpdf 2.2.3, pdf-parse 2.4.5, pdf.js-extract 1.0.1) produces identical text on all 4 fixtures: each run of spaces becomes one `" "` item. mupdf (`preserve-whitespace`), pdf2json and pdf-parse v1 keep the literal space runs. So `Total Due:      $5,230.29` is in the mupdf text and is not in the pdf.js text. The stored text format decides which quotes can be matched exactly.
- With pdf.js, one `getTextContent()` call gives both the text to store (`items.map(i => i.str + (i.hasEOL ? "\n" : "")).join("")`) and a 1:1 offset-to-item map. I located `Total Due: $5,230.29` at offset 665 of the invoice text, spanning items 55 to 57, with union bbox `[307.18, 397.67, 457.18, 405.53]` in PDF space (origin bottom-left, x0, y0, x1, y1). That is `[307.18, 386.47, 457.18, 394.33]` in top-left viewport coordinates at scale 1.
- That join rule is the same one pdf.js uses: `PDFFindController` builds page text the same way, and the `TextLayer` renders one `<span>` per item plus a `<br>` after every `hasEOL` item. So the stored text maps exactly onto the DOM text layer by item index.
- On all 4 fixtures, pdf.js 4.4.168, 5.4.296, 5.5.207 and 6.5.438 produced byte-identical item lists (str, hasEOL, transform, width). react-pdf 11.1.0 pins `pdfjs-dist` 6.5.438, which is the same version unpdf 2.2.3 bundles.
- unpdf runs with zero dependencies (3.5 MB installed, bundled serverless pdf.js 6.5.438, no canvas, no pdfjs-dist). Plain `pdfjs-dist` must use the `legacy` build on Node: the default build failed on Node 24.22.2 with `hashOriginal.toHex is not a function`.
- pdf-parse v1 (1.1.4) bundles pdf.js 1.10.100, which is from 2017. It failed with `bad XRef entry` on every fixture when called from an ES module with a normal `Buffer` from `readFileSync`, and worked when given a `Uint8Array` that owns its ArrayBuffer. pdf-parse v2 (2.4.5) hard-depends on pdfjs-dist 5.4.296 and on the native `@napi-rs/canvas` 0.1.80, and appends `\n\n-- 1 of 1 --\n\n` to the text by default.
- Loading two pdf.js copies in one Node process breaks: `The API version "5.4.296" does not match the Worker version "6.5.438"`. This happens if pdf-parse v2 and pdfjs-dist or unpdf are used together.
- Highlighting: react-pdf already provides the hook (`customTextRenderer({ str, itemIndex })` and `onGetTextSuccess`). The dedicated highlighter libraries are stale. react-pdf-highlighter last published 2024-09-14 (8.0.0-rc.0) and pins pdfjs-dist 4.4.168. react-pdf-highlighter-extended last published 2024-07-05 and has a peer dependency on React ^18.3.1. The @react-pdf-viewer GitHub repo is archived.
- Recommendation in short (Kavii decides): use unpdf behind the parser port and store the pdf.js text plus its items per version. In the UI, highlight with react-pdf `customTextRenderer` rather than a highlighter library. The one-way door is the stored text format and whether item positions are stored next to it.

## Candidates comparison

Registry facts come from `npm view <pkg> version license engines time --json` (run 2026-11-28). Repo facts come from `gh api repos/<owner>/<repo>` (stars, `open_issues_count` (which includes PRs), `pushed_at`, and the license as GitHub detects it).

| Library | Version, latest publish | License | Engine under the hood | Position data | Module format, Node engines | Native deps | Repo activity |
|---|---|---|---|---|---|---|---|
| [unpdf](https://github.com/unjs/unpdf) | 2.2.3, 2026-11-26 | MIT | Bundled serverless pdf.js 6.5.438 (measured with `getResolvedPDFJS()`) | Yes: `extractTextItems` returns `{str, x, y, width, height, fontSize, fontFamily, dir, hasEOL}`, and `getDocumentProxy` exposes the full pdf.js API | ESM only (`"type": "module"`, `.mjs` exports). The engines field was dropped in 2.2.3 ([commit 6c0f674](https://github.com/unjs/unpdf/commit/6c0f674)) | None. `pdfjs-dist` and `@napi-rs/canvas` are optional peers | 1279 stars, 0 open issues and PRs, pushed 2026-11-26 |
| [pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist) ([mozilla/pdf.js](https://github.com/mozilla/pdf.js)) | 6.5.438, 2026-11-01 | Apache-2.0 | pdf.js | Yes: `TextItem {str, dir, transform, width, height, fontName, hasEOL}` plus per-font `styles {ascent, descent}` ([api.d.ts typedef](https://github.com/mozilla/pdf.js/blob/master/src/display/api.js)) | ESM (`build/pdf.mjs`). `engines.node: ">=22.13.0 \|\| >=24"`. Use `legacy/build` on Node | Optional `@napi-rs/canvas` ^1.0.13, needed only for rendering. Text extraction gave identical output without it | 54202 stars, 464 open, pushed 2026-11-27, monthly releases ([releases](https://github.com/mozilla/pdf.js/releases)) |
| [pdf-parse](https://github.com/mehmet-kozan/pdf-parse) v2 | 2.4.5 (`latest`), 2025-10-20 | Apache-2.0 | pdfjs-dist 5.4.296 (exact pin) | `getText()` returns strings only. It has `getTable`, `getImage` and `getScreenshot`, but no public text-item positions in `PDFParse.d.ts` | Dual ESM and CJS. `engines.node: ">=20.16.0 <21 \|\| >=22.3.0"` | Hard dependency on `@napi-rs/canvas` 0.1.80, which has prebuilt gnu and musl binaries | 228 stars, 30 open, pushed 2026-05-04. The README mentions a "v3 supportware" sponsorship model |
| pdf-parse v1 | 1.1.4 (dist-tag `minor`), 2025-10-29. 1.1.1 was 2018-10-24 | MIT (per the original GitLab project; [gitlab.com/autokent/pdf-parse](https://gitlab.com/autokent/pdf-parse)) | Bundled pdf.js v1.10.100 (default), v1.9.426, v1.10.88, v2.0.550 | No positions in the result (`{numpages, info, metadata, text, version}`) | CJS | None | Same npm package name, now published from the v2 repo. 1.1.1 contains the known debug block that reads `./test/data/05-versions-space.pdf` when `!module.parent` (verified in the 1.1.1 tarball). 1.1.4 `index.js` no longer has it |
| [pdf2json](https://github.com/modesty/pdf2json) | 4.1.1, 2026-11-06 | Apache-2.0 on npm. GitHub detects `NOASSERTION` | Its own fork of pdf.js ("Built with pdf.js", README) | Yes: `Texts[] {x, y, w, R[{T, TS}]}` in "page units". Measured page `Width: 38.25, Height: 49.5` for 612 x 792 pt, so 16 pt per unit | Dual ESM and CJS. `engines.node: ">=22.23.2"` | None ("zero dependencies since v3.1.6") | 2217 stars, 78 open, pushed 2026-11-21 |
| [mupdf](https://github.com/ArtifexSoftware/mupdf.js) (mupdf.js) | 1.28.6, 2026-11-09 | AGPL-3.0-or-later, commercial license also offered ([README License](https://github.com/ArtifexSoftware/mupdf.js#license)) | MuPDF C engine compiled to WASM | Yes, the best granularity: per-character quads through `StructuredText.walk`, line and block bboxes in `asJSON()`, and `page.search(text)` returns quads | ESM only. No engines field | None (WASM). 14 MB installed | 614 stars, 16 open, pushed 2026-07-01 |
| [pdf.js-extract](https://github.com/ffalt/pdf.js-extract) | 1.0.1, 2026-04-19. Before that 0.2.1 in 2022-11 | MIT on npm. GitHub detects `NOASSERTION` | Bundled pdf.js 5.5.207 (`lib/pdfjs/version.json`) | Yes: `{str, x, y, width, height, transform, font{size, name, ascent, descent}, dir, hasEOL}` with y converted to top-left | Dual ESM and CJS. `engines.node: ">= 20.0.0"` | Dependency `dommatrix` only | 260 stars, 0 open, pushed 2026-09-19. Thin wrapper |

The `open_issues_count` values were captured, but I did not read individual issues for any of these. The counts are a coarse signal only.

## Measured results on the fixtures

Environment: macOS, Node v24.22.2. Packages were installed with `--ignore-scripts` into `$TMPDIR/pdfresearch/install*`. Each library ran in its own Node process, because sharing a process breaks pdf.js (see the version-mismatch note in the TL;DR).

### Fixture facts

- All 4 PDFs are PDF-1.3, one page, `MediaBox [0 0 612 792]`, and one font (`/BaseFont /Courier`, `/Encoding /WinAnsiEncoding`). They have no Producer or Creator. The xref offsets are valid (checked object by object).
- Every text line is a separate `BT x y Td (...) Tj ET`, with 14.17 pt line spacing and size 10. The invoice table rows and totals put the column gaps inside one string as literal spaces. The lease and report prose have no multi-space runs.
- The text is pure ASCII. No ligatures, no non-ASCII bytes, and no tables built from vector lines. This means ligature handling and NFKC normalization (`disableNormalization`) are untested by these fixtures.

### Text fidelity (invoice-001.pdf)

pdfjs-dist, unpdf and pdf-parse v2 give the same text, apart from the pdf-parse v2 page footer. This is the exact output (858 chars, 25 lines, no trailing newline):

```
MERIDIAN OFFICE SUPPLIES LLC
482 Commerce Way, Suite 210
Eastport, CA 94702
INVOICE
Invoice Number: INV-2025-0847
Issue Date: 2025-09-14
Due Date: 2025-10-14
Payment Terms: Net 30
Bill To:
Lomi Labs Inc.
900 Mission Street, Floor 5
San Francisco, CA 94103
Description Qty Unit Price Amount
----------------------------------------------------------------------
Standing desk, model SD-400 4 $589.00 $2,356.00
Ergonomic chair, model EC-220 4 $412.50 $1,650.00
Monitor arm, dual, model MA-2 6 $89.00 $534.00
Delivery and assembly 1 $275.00 $275.00
----------------------------------------------------------------------
Subtotal: $4,815.00
Sales Tax (8.625%): $415.29
Total Due: $5,230.29
Please reference the invoice number on all payments.
Payments by ACH to the account on file. A late fee of 1.5% per month
applies to balances outstanding past the due date.
```

mupdf (`toStructuredText("preserve-whitespace").asText()`, 1155 chars) keeps the column spacing and inserts a blank line between blocks:

```
INVOICE

Invoice Number: INV-2025-0847
...
Description                              Qty     Unit Price      Amount
Standing desk, model SD-400               4        $589.00    $2,356.00
...
                                              Total Due:      $5,230.29
```

How the other outputs differ from the pdfjs text (computed by script over all 4 fixtures):

| Library | Exactly equal to pdfjs | Equal after collapsing all whitespace | Differences |
|---|---|---|---|
| unpdf `extractText` | yes (4/4) | yes | none |
| pdf-parse v2 `getText` | no | no | Appends `\n\n-- 1 of 1 --\n\n` (default `pageJoiner`). With that removed, it equals pdfjs (checked on the invoice). Its default `lineEnforce` and `cellSeparator` (`\t`) logic can rewrite `item.str` on other PDFs ([PDFParse.js getPageText](https://github.com/mehmet-kozan/pdf-parse)). It did not fire here because the `" "` items close every gap |
| pdf-parse v1 | no | yes (4/4) | Leading `\n\n`. Keeps the literal space runs (1150 chars for the invoice) |
| mupdf | no | yes (4/4) | Keeps space runs, adds blank lines between blocks, trailing `\n\n` |
| pdf2json `getRawTextContent` | no | no | Lines come out in reverse order (bottom of the page first), with CRLF line endings, literal space runs, and a `----------------Page (0) Break----------------` marker |
| pdf.js-extract | n/a | n/a | Returns items, not text. Its item list matches pdf.js 6.5.438 exactly |

Hard-wrapped prose stays hard-wrapped in every library. Here are the first lease lines from pdf.js:

```
1. PARTIES. This Lease Agreement is entered into between Harborview
Residential LP ("Landlord") and Dana Okafor ("Tenant").
```

A quote that an LLM rewrites across the wrap, such as `between Harborview Residential LP`, is not found by exact `indexOf` (measured: offset -1). The form with `\n` is found at offset 145. Whether quote matching normalizes whitespace is a separate decision for the evidence-validation work. It is noted here because it interacts with the stored text format.

### Position items (pdfjs-dist 6.5.438, invoice)

`page.view = [0, 0, 612, 792]`, `styles = {"g_d0_f1": {"fontFamily": "monospace", "ascent": 0.629, "descent": -0.157}}`, 61 items. Selected items:

```
4  {"str":"Invoice Number: INV-2025-0847","transform":[10,0,0,10,31.18,668.53],"width":174,"height":10,"hasEOL":true}
5  {"str":"Issue","transform":[10,0,0,10,31.18,654.35],"width":30,"height":10,"hasEOL":false}
6  {"str":" ","transform":[10,0,0,10,61.18,654.35],"width":6,"height":0,"hasEOL":false}
7  {"str":"Date: 2025-09-14","transform":[10,0,0,10,67.18,654.35],"width":96,"height":10,"hasEOL":true}
55 {"str":"Total Due:","transform":[10,0,0,10,307.18,399.24],"width":60,"height":10,"hasEOL":false}
56 {"str":" ","transform":[10,0,0,10,367.18,399.24],"width":36,"height":0,"hasEOL":false}
57 {"str":"$5,230.29","transform":[10,0,0,10,403.18,399.24],"width":54,"height":10,"hasEOL":true}
```

Things to note:

- `transform[4..5]` is the baseline origin in PDF user space (origin bottom-left). `hypot(transform[2], transform[3])` is the font size (10).
- Whitespace items have `height: 0`, and their `width` covers the whole gap. Item 56 is 36 pt wide, which is the 6 literal spaces.
- pdf.js sometimes splits a line at a single space even though the source string is one `Tj` (items 5 to 7, `Issue Date: 2025-09-14`). Concatenation is unaffected. This is why whitespace runs collapse: the pdf.js evaluator turns every whitespace glyph into a spacing advance (`textRuns.addSpace()`) unless `keepWhiteSpace` is set ([src/core/evaluator.js](https://github.com/mozilla/pdf.js/blob/master/src/core/evaluator.js), `buildTextRun`).

Other libraries for the same line:

- unpdf `extractTextItems`: `{"str":"Total Due:","x":307.18,"y":399.24,"width":60,"height":10,"fontSize":10,"fontFamily":"monospace","dir":"ltr","hasEOL":false}`. These are the same items with flattened coordinates.
- pdf.js-extract: `{"str":"Total Due:","x":307.18,"y":392.76,"width":60,"height":10,"transform":[10,0,0,10,307.18,399.24],"font":{"size":10,"name":"Courier",...,"ascent":0.629,"descent":-0.157},"hasEOL":false}`. Here y is top-left.
- mupdf `asJSON()` line: `{"bbox":{"x":31,"y":114,"w":174,"h":12},"font":{"name":"Courier","size":10},"x":31,"y":123,"text":"Invoice Number: INV-2025-0847"}`. mupdf `walk` char: `"M" origin [31.18, 38.43] quad [31.18,29.11, 37.18,29.11, 31.18,41.6, 37.18,41.6]` (top-left, per character).
- mupdf `page.search("Total Due: $5,230.29")` returns two quads: `[307.18,383.44 .. 373.18,395.93]` and `[403.18,383.44 .. 457.18,395.93]`. The search also matched `Total Due:      $5,230.29` (6 spaces), so it ignores whitespace differences.
- pdf2json: `{"x":1.699,"y":23.797,"w":426,"R":[{"T":"                                              Total Due:      $5,230.29","TS":[4,13,0,0]}]}`. This is one item per `Tj` with leading spaces, so a sub-string position needs manual char-width arithmetic.

### Text plus offset-to-bbox map from one pass

Script: one `getTextContent()`. For each item, record `[start, end)` in the text being built, append `str`, and append `"\n"` if `hasEOL`. To locate a quote, run `indexOf` on that text, intersect `[start, end)` with each item span, and convert each slice into a rect. The rect is x from `e + offset * width / str.length`, and y from `f + descent * fontSize` to `f + ascent * fontSize`.

Measured results:

| Quote | Offset | Items | Union bbox, PDF space `[x0, y0, x1, y1]` |
|---|---|---|---|
| `Total Due: $5,230.29` | 665 | 55, 56, 57 | `[307.18, 397.67, 457.18, 405.53]` |
| `$5,230.29` | 676 | 57 | `[403.18, 397.67, 457.18, 405.53]` |
| `Invoice Number: INV-2025-0847` | 84 | 4 | `[31.18, 666.96, 205.18, 674.82]` |
| `Ergonomic chair, model EC-220 4 $412.50 $1,650.00` | 409 | 29 to 35 | `[31.18, 482.71, 457.18, 490.57]` |
| `Total Due:      $5,230.29` (literal PDF spacing) | not found | | |
| lease `between Harborview\nResidential LP ("Landlord") and Dana Okafor` | 145 | 2 items, 2 lines | two rects: `[325.18, 695.3, 433.18, 703.16]` and `[31.18, 681.13, 289.18, 688.99]` |

The rects line up with the mupdf quads for the same quote: x 307.18 to 457.18 on both. The y values differ only by origin and ascent convention.

A caveat: the `width / str.length` split inside an item is exact only for monospaced fonts. These fixtures are all Courier, so it is exact here. pdf.js `getTextContent` gives no per-glyph advances. For proportional fonts the sub-item rect would be approximate on the server. In the browser it can be measured exactly with a DOM `Range` over the text-layer span (pdf.js scales each span to the item width). mupdf gives exact per-character quads server-side.

### The text layer joins items the same way as stored text

- `TextLayer` creates one `<span role="presentation">` per item. That includes the `" "` items, because `hasText` is `str !== ""`. It appends a `<br role="presentation">` after any item with `hasEOL` (`#appendText` in [src/display/text_layer.js](https://github.com/mozilla/pdf.js/blob/master/src/display/text_layer.js); verified in the pdfjs-dist 6.5.438 build).
- So the layer's DOM `textContent` is the stored text with the `\n` characters removed, and each `\n` sits where a `<br>` is. The mapping `stored offset -> (item index, char offset)` is exact.
- `PDFFindController` (the pdf.js viewer's find bar) builds its searchable page text with the same rule: `strBuf.push(textItem.str); if (textItem.hasEOL) strBuf.push("\n")`, then runs `normalize()` and keeps a diff map back to the original ([web/pdf_find_controller.js](https://github.com/mozilla/pdf.js/blob/master/web/pdf_find_controller.js)).
- I compared item lists by dumping `getTextContent().items` with each pdf.js copy in its own process. pdf.js 4.4.168, 5.4.296 (from pdf-parse v2), 5.5.207 (from pdf.js-extract) and 6.5.438 are identical on all 4 fixtures: same count (61, 63, 23, 26), same str, hasEOL, transform and width. This shows a client can rebuild the server's items on these fixtures. It does not guarantee the same for every PDF or for every future pdf.js version.

### Side note: invoice v1 vs v2 text (pdf.js)

```
4c4    INVOICE                                -> INVOICE (REVISED)
7,8c7,8 Due Date: 2025-10-14                  -> Due Date: 2025-11-13
        Payment Terms: Net 30                 -> Payment Terms: Net 60
16c16  ...EC-220 4 $412.50 $1,650.00          -> ...EC-220 6 $412.50 $2,475.00
20,22c Subtotal / Sales Tax / Total Due       -> $5,640.00 / $486.45 / $6,126.45
+      This revised invoice supersedes the version issued on 2025-09-14 and
+      reflects two additional ergonomic chairs and updated payment terms.
```

What matters for the "unchanged evidence" work:

- Unchanged quotes move. `Invoice Number: INV-2025-0847` is at offset 84 in v1 and 94 in v2, and `Issue Date: 2025-09-14` moves from 114 to 124. Their PDF bboxes are identical in both versions. So offsets are not a stable identity for evidence, but the quote text is.
- `2025-09-14` occurs once in v1 and twice in v2 (the new trailing paragraph). A bare-value quote becomes ambiguous for both matching and highlighting.
- Of the expected invoice fields, only `due_date` and `total_amount` change.

## Positions and highlighting: library or build

What exists:

- **pdf.js itself.** `TextLayer` gives selectable, positioned spans. The `pdf_viewer` bundle (`PDFViewer`, `PDFFindController`, `TextLayerBuilder`, `EventBus`, all exported from `pdfjs-dist/web/pdf_viewer.mjs` 6.5.438) can find a phrase and highlight it. Driving that viewer from React is imperative glue code.
- **[react-pdf](https://github.com/wojtekmaj/react-pdf)** 11.1.0, MIT, published 2026-11-14, 11202 stars, 13 open. It renders `<Document>` and `<Page>` with a text layer, and pins `pdfjs-dist` 6.5.438, the same version unpdf bundles. It has the props this needs:
  - `onGetTextSuccess({ items, styles })`
  - `customTextRenderer({ str, itemIndex, ... })`. The README example is `str.replace(/ipsum/g, value => `<mark>${value}</mark>`)`. In the source, `itemIndex` indexes the default `page.getTextContent()` items ([src/Page/TextLayer.tsx](https://github.com/wojtekmaj/react-pdf/blob/main/packages/react-pdf/src/Page/TextLayer.tsx)), which are the same items the server would store.

  The README gives three setup notes: skip SSR in Next.js, set `GlobalWorkerOptions.workerSrc`, and possibly hoist `pdfjs-dist` under pnpm ([README](https://github.com/wojtekmaj/react-pdf/blob/main/packages/react-pdf/README.md)). Its peer dependency is React ^19.
- **[react-pdf-highlighter](https://github.com/agentcooper/react-pdf-highlighter)**, MIT. The latest tag is `8.0.0-rc.0`, published 2024-09-14. The last commit is 2024-09-14 and the repo was last pushed 2024-11-22. It pins `pdfjs-dist` 4.4.168. Its highlight format is `ScaledPosition { boundingRect: Scaled, rects: Scaled[], pageNumber, usePdfCoordinates? }` with `Scaled { x1, y1, x2, y2, width, height }` ([src/types.ts](https://github.com/agentcooper/react-pdf-highlighter/blob/main/src/types.ts)). With `usePdfCoordinates` it calls `viewport.convertToViewportRectangle` ([src/lib/coordinates.ts](https://github.com/agentcooper/react-pdf-highlighter/blob/main/src/lib/coordinates.ts)). pdf.js removed that method in [PR #21426](https://github.com/mozilla/pdf.js/pull/21426) (merged 2026-06-12), and it is absent from the 6.5.438 build (grep count 0). So the library is tied to its own old pdf.js copy, and using it next to react-pdf would ship two pdf.js versions.
- **[react-pdf-highlighter-extended](https://github.com/DanielArnould/react-pdf-highlighter-extended)** 8.1.0, MIT, published 2024-07-05 (last commit 2024-07-05). It uses the same `ScaledPosition` model, `pdfjs-dist ^4.4.168`, and has a peer dependency on `react ^18.3.1`, which excludes React 19.
- **[@react-pdf-viewer/core and /highlight](https://github.com/react-pdf-viewer/react-pdf-viewer)** 3.12.0, published 2023-03-21. The repo is archived. The peer dependency is `pdfjs-dist ^2.16.105 || ^3.0.279`. The license field is a URL (`https://react-pdf-viewer.dev/license`), not an SPDX id. I did not read those license terms.

Conclusion: no maintained library takes a verbatim quote string and highlights it in a PDF. The parts are maintained (pdf.js items, the text layer, react-pdf `customTextRenderer`). The highlighter libraries only add a rect-based highlight store and selection UI, which this review screen does not need. The remaining glue is small. I measured the server half of it above (quote to item spans to rects). The client half is either:

- (a) mark characters `[a, b)` of item `itemIndex` through `customTextRenderer`, or
- (b) draw absolutely positioned rects from stored PDF-space boxes over the canvas, using `viewport.convertToViewportPoint`.

I did not build or run the browser half.

## Node and Docker fit

- **unpdf.** ESM only, no runtime deps, bundles pdf.js and runs on Node without `pdfjs-dist` or canvas. Measured in a separate install with only unpdf: 3.5 MB `node_modules`, `extractText`, `extractTextItems` and `getDocumentProxy().getPage(1).getTextContent()` all worked. Its README says that if you plug in `pdfjs-dist` instead, you must import `pdfjs-dist/legacy/build/pdf.mjs`, because "the default pdfjs-dist entry ... fails on Node.js 24" ([README](https://github.com/unjs/unpdf#definepdfjsmodule)). I measured this: the non-legacy build failed on Node 24.22.2 with `hashOriginal.toHex is not a function`, and printed `Please use the legacy build in Node.js environments`.
- **pdfjs-dist.** 67 MB installed. `engines.node >=22.13.0 || >=24`. The optional `@napi-rs/canvas` (^1.0.13, with prebuilt `linux-x64-gnu`, `linux-x64-musl`, `linux-arm64-gnu` and `linux-arm64-musl` packages in 1.2.1) is needed only for rendering. With `--omit=optional`, text items were byte-identical. pdf.js only warned: `Cannot load "@napi-rs/canvas"`, `Cannot polyfill DOMMatrix`.
- **pdf-parse v2.** 57 MB, plus a hard dependency on the native `@napi-rs/canvas` 0.1.80 (prebuilt musl and gnu binaries exist). It nests its own pdfjs-dist 5.4.296, which conflicts with any other pdf.js loaded in the same process.
- **mupdf.** WASM, ESM only, 14 MB, no native build. AGPL-3.0: per its README, if you distribute it or provide it as a network service, you must release your source under the AGPL. That is a licensing decision for an evaluated take-home repo.
- **pdf2json.** No dependencies, dual format, `engines.node >=22.23.2`.
- **Workers.** In Node, pdf.js runs a "fake worker" in the main thread (pdf2json printed `Warning: Setting up fake worker.`). On these fixtures, each parse took a few ms after warm-up, so extraction running inline in the BullMQ worker process is not a CPU concern at this scale.
- **Alpine and slim.** No candidate needs node-gyp. The only native code (`@napi-rs/canvas`) ships prebuilt musl and glibc packages and is optional for text.

## What I could not verify

- I did not run any candidate inside a Linux container (node:24-slim or alpine). The Docker socket was outside this session's sandbox, so the Docker-fit claims come from package metadata, not a container run.
- I did not build or run the browser half (react-pdf `customTextRenderer` marking, or a rect overlay) in Next.js.
- Behaviour on proportional fonts, ligatures, Unicode normalization, rotated pages, multi-column layouts and scanned PDFs is untested. The fixtures are ASCII Courier only.
- I did not read the GitHub issue trackers in detail. The open-issue counts are raw `open_issues_count` (issues plus PRs).
- The root cause of the pdf-parse v1 `bad XRef entry` failure is not confirmed. What I saw: it failed on a `readFileSync` Buffer from an ES module (that Buffer had `byteOffset` 648 into a 65536-byte pool) and succeeded on a fresh `Uint8Array`. A likely cause is the bundled pdf.js 1.10.100 fake-worker message clone copying `value.buffer`, the whole pool (`build/pdf.js` around line 3937). This is an inference.
- The pdf-parse v1 license is taken from the original project, not re-read from the 1.1.4 tarball.
- I did not read the @react-pdf-viewer license terms.

## Recommendation (Kavii decides)

The recommendation is unpdf, with pdf.js-format text and items stored per version, and react-pdf `customTextRenderer` for highlighting.

**Parser.** Put unpdf behind the PDF parser port. Use `getDocumentProxy` and a single `getTextContent()` per page. From that one pass, build:

- the stored parsed text with the pdf.js join rule (`str + (hasEOL ? "\n" : "")`), and
- the item list (`str`, `transform`, `width`, `height`, `hasEOL`, plus font `ascent` and `descent`), stored next to the text for the same version.

Avoid `extractText({ mergePages: true })`: it applies an extra whitespace regex (`normalizeMergedText`) on top of the join. That changes nothing on these fixtures but would break offset alignment with the items on other PDFs.

**UI.** Highlight with react-pdf 11 `customTextRenderer`, using stored item spans: wrap chars `[a, b)` of `itemIndex` in `<mark>`. Do not adopt a highlighter library.

**Tradeoff.** The pdf.js text collapses the invoice column spacing to single spaces. That is better for LLM quotes and matching, but it is not the literal PDF string. mupdf would keep the spacing and give exact per-character quads, at the cost of the AGPL license.

**Doors.**

- One-way door: the format of the stored parsed text (the join rule and whitespace handling), and whether positions are stored with it. Evidence validation, "unchanged evidence" carry-over and highlighting for version N all read that stored artifact after version N+1 exists. Changing the format later means re-parsing every old version and re-validating every old quote. Storing the items now costs one JSON column (61 items for the invoice). It also removes the need for the client's pdf.js to reproduce the server's items exactly. That held across pdf.js 4.4 to 6.5 on these fixtures, but it is not guaranteed.
- Two-way doors: the library behind the parser port (anything pdf.js-based produces the same text here), and the UI highlighter (`customTextRenderer` marks, a rect overlay, or nothing).

**Leverage.** Storing the items next to the text is a few lines of code in the parser adapter and one column. It keeps highlighting possible as a later, cheap add-on, even though the brief calls highlighting only "a nice touch". The UI highlight itself can be cut without changing any stored data.
