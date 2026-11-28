export * as Redis from "./redis"

import { Redis as IORedis } from "ioredis"

export type Client = IORedis

/** BullMQ requires `maxRetriesPerRequest: null` on connections it blocks on. */
export function connect(url: string): Client {
  return new IORedis(url, { maxRetriesPerRequest: null })
}

/** Throws unless Redis answers PING. */
export async function ping(redis: Client): Promise<void> {
  const reply = await redis.ping()
  if (reply !== "PONG") throw new Error(`Unexpected PING reply: ${reply}`)
}
