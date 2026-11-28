import { defineConfig } from "tsdown"

// Workspace packages ship TS source, so they are bundled in; npm dependencies stay external.
export default defineConfig({
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  target: "node24",
  deps: { neverBundle: true, alwaysBundle: [/^@lomi\//] },
})
