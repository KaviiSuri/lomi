"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "../lib/api"

export default function Home() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => (await api.health.$get()).json(),
  })

  return (
    <main>
      <h1>Lomi</h1>
      {health.isPending && <p>Checking the API…</p>}
      {health.isError && <p>API unreachable: {health.error.message}</p>}
      {health.data && (
        <dl>
          <dt>API</dt>
          <dd>{health.data.status}</dd>
          <dt>Postgres</dt>
          <dd>{health.data.checks.postgres}</dd>
          <dt>Redis</dt>
          <dd>{health.data.checks.redis}</dd>
        </dl>
      )}
    </main>
  )
}
