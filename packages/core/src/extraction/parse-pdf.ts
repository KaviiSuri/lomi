import { getDocumentProxy, getResolvedPDFJS } from "unpdf"
import { Documents } from "../documents"

/**
 * Reads a PDF into Parsed Text with pdf.js (through unpdf), in one getTextContent() pass per page.
 * Page text follows the pdf.js join rule (`str`, then "\n" after an end-of-line item) that its find bar
 * and text layer use, so stored offsets line up with what react-pdf renders.
 */
export async function parsePdf(bytes: Uint8Array): Promise<Documents.ParsedText> {
  // pdf.js takes ownership of (and detaches) the buffer it is given.
  const pdf = await getDocumentProxy(new Uint8Array(bytes))
  const pdfjs = await getResolvedPDFJS()

  let text = ""
  const pages: Documents.Page[] = []
  for (let number = 1; number <= pdf.numPages; number++) {
    if (number > 1) text += Documents.PAGE_SEPARATOR
    const page = await pdf.getPage(number)
    const [x0, y0, x1, y1] = page.view
    const content = await page.getTextContent()

    const start = text.length
    const items: Documents.TextItem[] = []
    for (const item of content.items) {
      if (!("str" in item)) continue // marked-content markers carry no text
      items.push({
        str: item.str,
        start: text.length,
        transform: item.transform,
        width: item.width,
        height: item.height,
        hasEOL: item.hasEOL,
      })
      text += item.str + (item.hasEOL ? "\n" : "")
    }

    const styles = Object.fromEntries(
      Object.entries(content.styles).map(([font, s]) => [
        font,
        { fontFamily: s.fontFamily, ascent: s.ascent, descent: s.descent },
      ]),
    )
    pages.push({ width: (x1 ?? 0) - (x0 ?? 0), height: (y1 ?? 0) - (y0 ?? 0), start, styles, items })
  }
  await pdf.loadingTask.destroy()

  return { text, pages, parser: "unpdf", parserVersion: `pdf.js ${pdfjs.version}` }
}
