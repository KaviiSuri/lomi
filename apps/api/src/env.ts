import { z } from "zod"

const Env = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url(),
  STORAGE_DIR: z.string().min(1),
  PORT: z.coerce.number().int().default(3001),
  WEB_ORIGIN: z.url().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
})

export type Env = z.infer<typeof Env>

/** Parses the process env, or exits with every problem listed. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = Env.safeParse(source)
  if (result.success) return result.data
  console.error(`Invalid environment:\n${z.prettifyError(result.error)}`)
  process.exit(1)
}
