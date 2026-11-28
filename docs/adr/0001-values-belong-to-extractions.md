# Values belong to Extractions; a Version has a Latest and a Current Extraction

Every run of the LLM over a Version is its own Extraction, kept with its full LLM conversation and outcome, and each extracted Extraction keeps its own Values forever. A Version points at two Extractions: the Latest Extraction, whose status is what the UI shows, and the Current Extraction (the latest extracted one), whose Values are shown and reviewed. We chose this over one set of Values per Version, overwritten on retry, because overwriting leaves no record of why a retry happened or what a new model changed. The brief's "no duplicate values" rule holds because a Version shows exactly one Current Extraction and has at most one Extraction queued or extracting at a time.

## Consequences

- A failed re-extract does not hide good Values: the reviewer keeps the Current Extraction's Values under a banner saying the Latest Extraction failed.
- Carry-over compares a new Current Extraction with the one before it, whether that came from the same Version (re-extract) or the previous Version (new upload). A Review carries over only when the Evidence and the extracted content are both unchanged.
- Storage grows with every Extraction. At a page per document this is negligible.
