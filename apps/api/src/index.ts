import { createBullBoard } from "@bull-board/api"
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter"
import { HonoAdapter } from "@bull-board/hono"
import { serve } from "@hono/node-server"
import { serveStatic } from "@hono/node-server/serve-static"
import { Database } from "@lomi/core/database"
import { Extraction } from "@lomi/core/extraction"
import { FileStorage } from "@lomi/core/file-storage"
import { Redis } from "@lomi/core/redis"
import { Hono } from "hono"
import { pinoLogger } from "hono-pino"
import { pino } from "pino"
import { createApp } from "./app"
import { parseEnv } from "./env"

const env = parseEnv()
// `name` comes from a mixin, not a binding: hono-pino copies root bindings into each request child, which printed them twice.
const logger = pino({ level: env.LOG_LEVEL, mixin: () => ({ name: "api" }) })

const db = Database.connect(env.DATABASE_URL)
const redis = Redis.connect(env.REDIS_URL)
redis.on("error", (err) => logger.error({ err }, "redis connection error"))

// Opened at startup so an unwritable volume fails here, not on the first upload. Handed to use cases as they land.
await FileStorage.local(env.STORAGE_DIR)

const dashboard = new HonoAdapter(serveStatic).setBasePath("/admin/queues")
createBullBoard({ queues: [new BullMQAdapter(Extraction.queue(redis))], serverAdapter: dashboard })

const server = new Hono()
  .use(pinoLogger({ pino: logger }))
  .route(
    "/",
    createApp({
      webOrigin: env.WEB_ORIGIN,
      checks: { postgres: () => Database.ping(db), redis: () => Redis.ping(redis) },
    }),
  )
  .route("/admin/queues", dashboard.registerPlugin())

const http = serve({ fetch: server.fetch, port: env.PORT }, ({ port }) => logger.info({ port }, "api listening"))

async function shutdown(signal: string) {
  logger.info({ signal }, "api shutting down")
  http.close()
  await Promise.allSettled([db.$disconnect(), redis.quit()])
  process.exit(0)
}
process.once("SIGTERM", () => void shutdown("SIGTERM"))
process.once("SIGINT", () => void shutdown("SIGINT"))
