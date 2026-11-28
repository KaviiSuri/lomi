# The LLM reads our stored Parsed Text, not the PDF

The extraction prompt sends the Version's stored Parsed Text, unchanged inside `<document>` tags, and never the PDF. Every provider reads a PDF through its own text extraction plus page images, so its quotes would come from a different string than the one we validate Evidence against, store spans into (ADR 0003), highlight, and anchor carry-over on (ADR 0005). Sending our text makes the model, the Verbatim check, the UI and carry-over share one string by construction, whatever provider or PDF extractor sits behind the AI SDK. We give up the page images. On #16's live runs with `gemini-3.8-flash` they bought nothing on these fixtures. Text input gave 40 of 40 Verbatim quotes and PDF input also gave 40 of 40, byte-exact in our text, with identical values. So the choice rests on the guarantee, not on a measured failure.

## Consequences

- A scanned PDF has no Parsed Text and fails as `pdf_no_text` (#18). The LLM is never asked to read it from images, since no quote it gave could be Verbatim in our text.
- Switching to PDF input later would need a measured Verbatim pass rate per provider, because the guarantee becomes an observation.
