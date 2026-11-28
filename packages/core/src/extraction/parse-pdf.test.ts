import { readFile } from "node:fs/promises"
import { describe, expect, test } from "vitest"
import { Documents } from "../documents"
import { parsePdf } from "./parse-pdf"
import { matchVerbatim } from "./verbatim"

const fixture = (name: string) => readFile(new URL(`../../../../fixtures/documents/${name}`, import.meta.url))

describe("parsePdf", () => {
  test("reads the invoice with the pdf.js join rule", async () => {
    const parsed = await parsePdf(await fixture("invoice-001.pdf"))
    expect(parsed.text.startsWith("MERIDIAN OFFICE SUPPLIES LLC\n482 Commerce Way, Suite 210\n")).toBe(true)
    // pdf.js collapses the PDF's column padding into single spaces.
    expect(parsed.text).toContain("\nTotal Due: $5,230.29\n")
    expect(parsed.text).toHaveLength(858)
    expect(parsed.pages).toHaveLength(1)
    expect(parsed.pages[0]).toMatchObject({ width: 612, height: 792, start: 0 })
  })

  test("records each item's offset so a span maps back to items", async () => {
    const parsed = await parsePdf(await fixture("invoice-001.pdf"))
    for (const item of parsed.pages.flatMap((p) => p.items)) {
      expect(parsed.text.slice(item.start, item.start + item.str.length)).toBe(item.str)
    }
  })

  test("produces the shape the Parsed Text schema accepts", async () => {
    const parsed = await parsePdf(await fixture("lease-excerpt-001.pdf"))
    expect(Documents.ParsedText.parse(parsed)).toEqual(parsed)
    expect(parsed.parser).toBe("unpdf")
    expect(parsed.parserVersion).toMatch(/^pdf\.js \d+\.\d+\.\d+$/)
  })

  test("its text is what Evidence is matched against", async () => {
    const parsed = await parsePdf(await fixture("lease-excerpt-001.pdf"))
    const match = matchVerbatim(parsed.text, 'between Harborview Residential LP ("Landlord")')
    expect(match?.passage).toBe('between Harborview\nResidential LP ("Landlord")')
  })
})
