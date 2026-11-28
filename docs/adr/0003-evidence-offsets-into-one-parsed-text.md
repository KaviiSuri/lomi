# Evidence is stored as offset spans into one Parsed Text string per Version

Each Version has one Parsed Text string, its pages joined by `"\n\n"`, and every Evidence occurrence is stored as a `[start, end)` span into that string, counted in JavaScript string units (UTF-16 code units). Each stored pdf.js item also records its own start offset. We chose one string over per-page text so a quote that crosses a page break can still match, and JavaScript units over code points because the matcher, the parser output and react-pdf all index strings that way. The cost is that Postgres `substring` counts code points, so slicing Evidence in SQL can drift on non-ASCII text; all slicing happens in TypeScript.

## Consequences

- Changing the page join or the offset unit means rewriting every stored span and item offset, so both are fixed here.
- Highlighting maps a span to items by lookup, without rerunning the matcher.
