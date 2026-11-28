import { describe, expect, test } from "vitest"
import { matchVerbatim } from "./verbatim"

describe("matchVerbatim", () => {
  test("finds an exact quote and cuts the passage from the text", () => {
    const text = "Invoice Number: INV-2025-0847\nIssue Date: 2025-09-14"
    expect(matchVerbatim(text, "INV-2025-0847")).toEqual({
      passage: "INV-2025-0847",
      occurrences: [{ start: 16, end: 29 }],
    })
  })

  test("treats any whitespace run as one space, in either the text or the quote", () => {
    const text = 'between Harborview\nResidential LP ("Landlord")'
    const match = matchVerbatim(text, "Harborview  Residential\tLP")
    expect(match?.passage).toBe("Harborview\nResidential LP")
  })

  test("ignores a line break right after a hyphen", () => {
    const text = "the security de-\nposit is due"
    expect(matchVerbatim(text, "security de-posit")?.passage).toBe("security de-\nposit")
  })

  test("keeps a space after a hyphen that is not followed by a line break", () => {
    expect(matchVerbatim("a- b", "a-b")).toBeUndefined()
  })

  test("counts curly quotes and dash variants as their plain forms", () => {
    const text = "\u201CLandlord\u201D \u2013 Tenant\u2019s rent"
    expect(matchVerbatim(text, `"Landlord" - Tenant's rent`)?.passage).toBe(text)
  })

  test("applies NFKC compatibility forms", () => {
    const text = "the \uFB01nal amount"
    expect(matchVerbatim(text, "final amount")?.passage).toBe("\uFB01nal amount")
  })

  test("matches composed and decomposed accents alike", () => {
    expect(matchVerbatim("Caf\u00E9 Rue", "Cafe\u0301 Rue")?.passage).toBe("Caf\u00E9 Rue")
  })

  test("is case sensitive", () => {
    expect(matchVerbatim("Total Due: $5,230.29", "total due: $5,230.29")).toBeUndefined()
  })

  test("requires all other punctuation to match", () => {
    expect(matchVerbatim("Total Due: $5,230.29", "Total Due $5,230.29")).toBeUndefined()
  })

  test("never accepts an empty or whitespace-only quote", () => {
    expect(matchVerbatim("some text", "")).toBeUndefined()
    expect(matchVerbatim("some  text", " \n\t")).toBeUndefined()
  })

  test("rejects a made-up quote", () => {
    expect(matchVerbatim("Total Due: $5,230.29", "Total Due: $5,320.29")).toBeUndefined()
  })

  test("records every occurrence of a repeated quote", () => {
    const text = "Issue Date: 2025-09-14\nsupersedes the version issued on 2025-09-14."
    expect(matchVerbatim(text, "2025-09-14")?.occurrences).toEqual([
      { start: 12, end: 22 },
      { start: 56, end: 66 },
    ])
  })
})
