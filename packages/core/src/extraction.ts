export * as Extraction from "./extraction"

import { Queue } from "bullmq"
import type { Redis } from "./redis"

export { parsePdf } from "./extraction/parse-pdf"
export { matchVerbatim, type Span, type VerbatimMatch } from "./extraction/verbatim"

export const queueName = "extraction"

/** The BullMQ queue extraction work runs through. Redis only coordinates; outcomes live in Postgres. */
export function queue(redis: Redis.Client): Queue {
  return new Queue(queueName, { connection: redis })
}
