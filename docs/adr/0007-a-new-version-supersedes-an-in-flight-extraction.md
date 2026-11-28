# A new Version supersedes an earlier Version's in-flight Extraction

When a new Version is uploaded while an earlier Version of the same Document has an Extraction queued or extracting (including one waiting out a Retry delay), the upload marks that Extraction `superseded` and the new Version's Extraction starts at once. A superseded Extraction never writes Values. The new Version takes its Previous Values from the nearest earlier Version that has a Current Extraction, as it would anyway.

We chose this over rejecting the upload, because the brief's scenario is a client sending a legitimate revision, and a rejection makes the user upload it again later. We chose it over queueing the new Version behind the old one, because waiting buys almost nothing. The old Version stops accepting Reviews the moment the new one exists (#19's `value_superseded`). If the in-flight run is the old Version's first, it has no Reviews to carry over. If it is a Retry, the reviewed Current Extraction it would replace is already there to compare against. Queueing would also need a per-Document gate in the worker and the reconcile, on top of the per-Version partial unique, and could hold the new Version for minutes across three automatic Retries.

## Consequences

- `ExtractionStatus` gains `superseded`. It is not in flight, so the partial unique and the reconcile ignore it, and it is not `failed`, so nothing offers a Retry on it.
- The superseded run is not aborted. The worker's final write is conditional on `status='extracting'`, so the result is dropped when it arrives. The cost is at most one LLM call's timeout.
- Only the Current Version can start an Extraction. A manual Retry or Re-extract on an older Version gets a 409 `version_superseded`, and an automatic Retry is inserted only while its Version is still current. The upload and the worker's failure transaction both take a row lock on the Document to close the race.
- A new Version with no Current Extraction yet (queued, extracting, or its first Extraction failed) shows no Values. Its screen links to the previous Version, which stays readable but read-only. It never shows the older Version's Values, because their Evidence points into a different Parsed Text from the PDF on screen.
