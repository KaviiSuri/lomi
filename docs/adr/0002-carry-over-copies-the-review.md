# A carry-over writes a copied Review; each Value stores its Previous Value

When a new Current Extraction is written, each Value records its Previous Value (`previousValueId`) at that moment, and each Value that carries over gets a new Review row copied from the Review in effect on the Previous Value (kind, content, note, reviewer), with `carriedFromReviewId` pointing at the source. Carried Over means the Review in effect has `carriedFromReviewId` set. We chose this over a pointer from the new Value to the old Review, which makes one Value's Review History span two Values and leaves a later Review overriding a row it does not own, and over computing carry-over at read time, which would change what old screens show whenever the carry-over rule (#19) changes.

## Consequences

- Each Value's Review History is self-contained: its own rows, ordered by `sequence`, the highest one in effect.
- Carry-over is decided once, when the Extraction is written, and stays as decided.
- A carried Review names the original Reviewer; `carriedFromReviewId` says where it came from.
