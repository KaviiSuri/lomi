import type { AppType } from "@lomi/api/rpc"
import { hc } from "hono/client"

const baseUrl = process.env.NEXT_PUBLIC_API_URL
if (!baseUrl) throw new Error("NEXT_PUBLIC_API_URL is not set")

/** Typed client for the API. The browser calls the API directly; there is no proxy. */
export const api = hc<AppType>(baseUrl, { init: { credentials: "include" } })
