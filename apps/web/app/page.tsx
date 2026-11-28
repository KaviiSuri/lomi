"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "../lib/api"

export default function Home() {
  return (
    <main>
      <h1>Lomi</h1>
      <ApiHealth />
    </main>
  )
}

function ApiHealth() {
  const health = useHealth()
  if (health.isPending) return <p>Checking the API…</p>
  if (health.isError) return <p>API unreachable: {health.error.message}</p>
  return (
    <dl>
      <HealthRow label="API" status={health.data.status} />
      <HealthRow label="Postgres" status={health.data.checks.postgres} />
      <HealthRow label="Redis" status={health.data.checks.redis} />
    </dl>
  )
}

function HealthRow({ label, status }: { label: string; status: "ok" | "down" }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{status}</dd>
    </>
  )
}

/** The API answers 503 with the same body when a dependency is down, so both statuses are data, not errors. */
function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: async () => (await api.health.$get()).json(),
  })
}
