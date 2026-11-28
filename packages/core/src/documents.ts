export * as Documents from "./documents"

import { z } from "zod"

/** Pages of one Version's Parsed Text are joined with this (ADR 0003). */
export const PAGE_SEPARATOR = "\n\n"

/** A pdf.js text item, with `start`: its UTF-16 offset in the Parsed Text. */
export const TextItem = z.object({
  str: z.string(),
  start: z.number().int().nonnegative(),
  transform: z.array(z.number()).length(6),
  width: z.number(),
  height: z.number(),
  hasEOL: z.boolean(),
})

export const Page = z.object({
  width: z.number(),
  height: z.number(),
  /** UTF-16 offset of the page's first character in the Parsed Text. */
  start: z.number().int().nonnegative(),
  /** pdf.js font styles keyed by font name, needed to place highlights. */
  styles: z.record(z.string(), z.object({ fontFamily: z.string(), ascent: z.number(), descent: z.number() })),
  items: z.array(TextItem),
})

/**
 * The text read out of a Version's PDF, and the pdf.js items it was built from.
 * Evidence spans index `text`; items map a span back to positions on the page.
 */
export const ParsedText = z.object({
  text: z.string(),
  pages: z.array(Page),
  parser: z.string(),
  parserVersion: z.string(),
})

export type TextItem = z.infer<typeof TextItem>
export type Page = z.infer<typeof Page>
export type ParsedText = z.infer<typeof ParsedText>
