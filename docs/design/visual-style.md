# Visual style

Decided in [#24](https://github.com/KaviiSuri/lomi/issues/24). The test every choice answers: a reviewer opening a document sees what needs their attention within five seconds.

## Stack

- Tailwind CSS v4 and shadcn/ui on Radix primitives. Add components one at a time as screens need them; they live in `apps/web`.
- Start from shadcn preset [`b6ae1bHSC`](https://ui.shadcn.com/create?preset=b6ae1bHSC&base=radix): style Rhea (compact, rounded), base and theme mauve, font Figtree, radius large, icons lucide. Apply it once with `shadcn apply --preset b6ae1bHSC` before customising any component, because re-applying rewrites component files.
- Icons: lucide-react.
- Light and dark mode. The preset ships both; our status tokens below add both.
- Document rendering: react-pdf with `customTextRenderer`, on pdf.js 6.5.438 (decided in [#12](https://github.com/KaviiSuri/lomi/issues/12)).

## Type

- Figtree for labels and interface text.
- JetBrains Mono for extracted values and quotes, so a value and its passage compare character by character and digits line up.

## The look

The PDF is a page sitting on a lilac-grey desk. Every quote in it carries a soft pastel highlighter stroke in its status colour. Selecting a value turns its stroke fluorescent and dims every other stroke and row to about a third. No tickmarks or other glyphs are drawn on or beside the PDF.

## Status

Status is always colour plus a plain-English label. Never colour alone, never jargon.

| Domain term | Label on screen | Light fill | Light selected | Dark fill | Dark selected |
| --- | --- | --- | --- | --- | --- |
| Pending | Needs review | `#ffe98a` | `#ffd21f` | `rgba(255,222,90,.24)` | `rgba(255,214,40,.7)` |
| Approved | Approved | `#c9f2dc` | `#4ee39a` | `rgba(80,230,160,.16)` | `rgba(80,230,160,.55)` |
| Corrected | Corrected | `#ddd3ff` | `#a98bff` | `rgba(170,140,255,.22)` | `rgba(170,140,255,.65)` |
| Gap | Not found | `#ffd3dd` | n/a, no passage | `rgba(255,120,150,.18)` | n/a |

- Carried over is not a colour. It is written out: "carried over from v1".
- A changed value shows its previous value and review in words: "was 2025-10-14, approved in v1".
- Document states use the same palette: queued and extracted are neutral, extracting is a calm tint, failed is rose with a Retry action.
- Highlights use `mix-blend-mode: multiply` in light mode and `screen` in dark mode, so the ink stays readable through them.

## Layout requirements for the review screen

Handed to [#25](https://github.com/KaviiSuri/lomi/issues/25), which owns screens and flows.

- A compact values list sits beside the PDF. The list is the overview: every value, its status and its page, readable without touching the PDF, at any page count.
- Linked both ways: clicking a row jumps the PDF to that page and brightens its passage; clicking a passage selects its row.
- One floating note, beside the selected passage, for the selected value only.
- List order: needs review first, then done, gaps last. Within each group, the document type's field order.

## Overlapping quotes

- The selected value's highlight is drawn on top.
- With nothing selected, the more urgent state wins: pending, then corrected, then approved.
- Clicking an overlap selects the shortest quote under the cursor.

## Mock

[`review-screen-mock.html`](./review-screen-mock.html) shows the layout, palette and selection behaviour on the revised invoice. Open it in a browser.
