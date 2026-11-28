export * as Database from "./database"

import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "./database/generated/client"

export type Client = PrismaClient

export function connect(url: string): Client {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
}

/** Throws unless Postgres answers a query. */
export async function ping(db: Client): Promise<void> {
  await db.$queryRaw`SELECT 1`
}
