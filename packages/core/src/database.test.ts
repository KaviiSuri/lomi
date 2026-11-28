import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql"
import { afterAll, beforeAll, expect, test } from "vitest"
import { Database } from "./database"

let container: StartedPostgreSqlContainer

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:18-alpine").start()
}, 120_000)

afterAll(async () => {
  await container?.stop()
})

test("ping resolves against a running Postgres", async () => {
  const db = Database.connect(container.getConnectionUri())
  await expect(Database.ping(db)).resolves.toBeUndefined()
  await db.$disconnect()
})

test("ping rejects when Postgres is unreachable", async () => {
  const db = Database.connect("postgresql://lomi:lomi@127.0.0.1:1/lomi")
  await expect(Database.ping(db)).rejects.toThrow()
  await db.$disconnect()
})
