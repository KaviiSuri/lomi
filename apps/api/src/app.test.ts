import { describe, expect, test } from "vitest"
import { createApp } from "./app"

const up = async () => {}
const down = async () => {
  throw new Error("connection refused")
}

describe("GET /health", () => {
  test("is 200 when Postgres and Redis both answer", async () => {
    const app = createApp({ webOrigin: "http://localhost:3000", checks: { postgres: up, redis: up } })
    const res = await app.request("/health")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "ok", checks: { postgres: "ok", redis: "ok" } })
  })

  test("is 503 and names the failing check when one is down", async () => {
    const app = createApp({ webOrigin: "http://localhost:3000", checks: { postgres: up, redis: down } })
    const res = await app.request("/health")
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ status: "down", checks: { postgres: "ok", redis: "down" } })
  })

  test("counts a check that never answers as down", async () => {
    const hang = () => new Promise<void>(() => {})
    const app = createApp({
      webOrigin: "http://localhost:3000",
      checks: { postgres: hang, redis: up },
      checkTimeoutMs: 50,
    })
    const res = await app.request("/health")
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ status: "down", checks: { postgres: "down", redis: "ok" } })
  })

  test("allows the web origin with credentials and no other origin", async () => {
    const app = createApp({ webOrigin: "http://localhost:3000", checks: { postgres: up, redis: up } })
    const allowed = await app.request("/health", { headers: { Origin: "http://localhost:3000" } })
    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://localhost:3000")
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true")
    const other = await app.request("/health", { headers: { Origin: "http://evil.test" } })
    expect(other.headers.get("access-control-allow-origin")).toBeNull()
  })
})
