import { RedisContainer, type StartedRedisContainer } from "@testcontainers/redis"
import { afterAll, beforeAll, expect, test } from "vitest"
import { Redis } from "./redis"

let container: StartedRedisContainer

beforeAll(async () => {
  container = await new RedisContainer("redis:8-alpine").start()
}, 120_000)

afterAll(async () => {
  await container?.stop()
})

test("ping resolves against a running Redis", async () => {
  const redis = Redis.connect(container.getConnectionUrl())
  await expect(Redis.ping(redis)).resolves.toBeUndefined()
  redis.disconnect()
})

test("ping rejects when Redis is unreachable", async () => {
  const redis = new (await import("ioredis")).Redis("redis://127.0.0.1:1", {
    maxRetriesPerRequest: 0,
    retryStrategy: () => null,
  })
  redis.on("error", () => {})
  await expect(Redis.ping(redis)).rejects.toThrow()
  redis.disconnect()
})
