// Verbatim matching of an LLM quote against a Version's Parsed Text (#17).
//
// A quote is Verbatim when it appears in the Parsed Text character for character,
// except for differences the parser or typography introduces:
// - any run of whitespace counts as one space
// - a line break right after a hyphen is ignored
// - Unicode compatibility forms (NFKC), curly quotes and dash variants count as their plain forms
// Case and all other punctuation must match. An empty or whitespace-only quote is never Verbatim.

// pdf.js find-bar table (web/pdf_find_controller.js, CHARACTERS_TO_NORMALIZE),
// plus the dash variants #17 adds. Looked up before NFKC.
const CHARACTERS_TO_NORMALIZE = new Map([
  ["\u2010", "-"], // Hyphen
  ["\u2011", "-"], // Non-breaking hyphen
  ["\u2012", "-"], // Figure dash
  ["\u2013", "-"], // En dash
  ["\u2014", "-"], // Em dash
  ["\u2015", "-"], // Horizontal bar
  ["\u2212", "-"], // Minus sign
  ["\u2018", "'"], // Left single quotation mark
  ["\u2019", "'"], // Right single quotation mark
  ["\u201A", "'"], // Single low-9 quotation mark
  ["\u201B", "'"], // Single high-reversed-9 quotation mark
  ["\u201C", '"'], // Left double quotation mark
  ["\u201D", '"'], // Right double quotation mark
  ["\u201E", '"'], // Double low-9 quotation mark
  ["\u201F", '"'], // Double high-reversed-9 quotation mark
  ["\u00BC", "1/4"], // Vulgar fraction one quarter
  ["\u00BD", "1/2"], // Vulgar fraction one half
  ["\u00BE", "3/4"], // Vulgar fraction three quarters
])

const WHITESPACE = /^\s+$/u
const LINE_BREAK = /[\n\r\u2028\u2029]/u
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** `[start, end)` offsets into the Parsed Text. */
export type Occurrence = { start: number; end: number }

export type VerbatimMatch = {
  /** The passage cut from the Parsed Text at the first occurrence. */
  passage: string
  /** Every place the quote occurs, in text order. */
  occurrences: Occurrence[]
}

/**
 * Finds every Verbatim occurrence of `quote` in `text`.
 * Returns undefined when the quote is not Verbatim anywhere.
 */
export function matchVerbatim(text: string, quote: string): VerbatimMatch | undefined {
  const needle = normalize(quote).chars
  if (!needle.trim()) return undefined

  const haystack = normalize(text)
  const occurrences: Occurrence[] = []
  for (let at = haystack.chars.indexOf(needle); at !== -1; at = haystack.chars.indexOf(needle, at + 1)) {
    occurrences.push({
      start: haystack.start[at] as number,
      end: haystack.end[at + needle.length - 1] as number,
    })
  }

  const first = occurrences[0]
  if (!first) return undefined
  return { passage: text.slice(first.start, first.end), occurrences }
}

// The normalised string, with the source `[start, end)` of every normalised UTF-16 unit.
type Normalized = { chars: string; start: number[]; end: number[] }

function normalize(source: string): Normalized {
  const out: Normalized = { chars: "", start: [], end: [] }
  const push = (chars: string, start: number, end: number) => {
    out.chars += chars
    for (let i = 0; i < chars.length; i++) {
      out.start.push(start)
      out.end.push(end)
    }
  }

  // A pending whitespace run, flushed when the next non-whitespace grapheme arrives.
  let run: { start: number; end: number; lineBreak: boolean } | undefined
  const flush = () => {
    if (!run) return
    const hyphenatedBreak = run.lineBreak && out.chars.endsWith("-")
    if (!hyphenatedBreak) push(" ", run.start, run.end)
    run = undefined
  }

  for (const { segment, index } of graphemes.segment(source)) {
    const end = index + segment.length
    if (WHITESPACE.test(segment)) {
      const lineBreak = LINE_BREAK.test(segment)
      run = run ? { start: run.start, end, lineBreak: run.lineBreak || lineBreak } : { start: index, end, lineBreak }
      continue
    }
    flush()
    push(CHARACTERS_TO_NORMALIZE.get(segment) ?? segment.normalize("NFKC"), index, end)
  }
  flush()
  return out
}
