import { Hono } from "hono"
import { cors } from "hono/cors"

type Check = () => Promise<void>

export type AppDeps = {
  webOrigin: string
  checks: { postgres: Check; redis: Check }
  /** A check that has not answered by then counts as down. Clients queue commands while disconnected, so a dead dependency hangs rather than throws. */
  checkTimeoutMs?: number
}

async function status(check: Check, timeoutMs: number): Promise<"ok" | "down"> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("check timed out")), timeoutMs)
  })
  try {
    await Promise.race([check(), timeout])
    return "ok"
  } catch {
    return "down"
  } finally {
    clearTimeout(timer)
  }
}

/** The HTTP routes. Infrastructure (logging, dashboards, the server) is wired in index.ts. */
export function createApp(deps: AppDeps) {
  const timeoutMs = deps.checkTimeoutMs ?? 2000
  return new Hono()
    .use(cors({ origin: (origin) => (origin === deps.webOrigin ? origin : null), credentials: true }))
    .get("/health", async (c) => {
      const [postgres, redis] = await Promise.all([
        status(deps.checks.postgres, timeoutMs),
        status(deps.checks.redis, timeoutMs),
      ])
      const ok = postgres === "ok" && redis === "ok"
      return c.json({ status: ok ? "ok" : "down", checks: { postgres, redis } } as const, ok ? 200 : 503)
    })
}

export type AppType = ReturnType<typeof createApp>
