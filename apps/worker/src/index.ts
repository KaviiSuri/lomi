import { FileStorage } from "@lomi/core/file-storage"
import { Redis } from "@lomi/core/redis"
import { pino } from "pino"
import { parseEnv } from "./env"

// Composition root for background work. Job processors are registered here once extraction exists.
const env = parseEnv()
const logger = pino({ name: "worker", level: env.LOG_LEVEL })

const redis = Redis.connect(env.REDIS_URL)
redis.on("error", (err) => logger.error({ err }, "redis connection error"))

// Opened at startup so an unwritable volume fails here, not on the first upload. Handed to use cases as they land.
await FileStorage.local(env.STORAGE_DIR)

await Redis.ping(redis)
logger.info("worker ready")

async function shutdown(signal: string) {
  logger.info({ signal }, "worker shutting down")
  await redis.quit()
  process.exit(0)
}
process.once("SIGTERM", () => void shutdown("SIGTERM"))
process.once("SIGINT", () => void shutdown("SIGINT"))
