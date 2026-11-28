import { mkdtemp, readdir, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, test } from "vitest"
import { FileStorage } from "../file-storage"

let root: string

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "lomi-storage-"))
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

test("returns the bytes stored under a key, in nested folders", async () => {
  const store = await FileStorage.local(root)
  await store.put("documents/doc-1/v1.pdf", new Uint8Array([37, 80, 68, 70]))
  expect(await store.get("documents/doc-1/v1.pdf")).toEqual(new Uint8Array([37, 80, 68, 70]))
})

test("put replaces what was stored and leaves no temp files behind", async () => {
  const store = await FileStorage.local(root)
  await store.put("a.pdf", new Uint8Array([1]))
  await store.put("a.pdf", new Uint8Array([2]))
  expect(await store.get("a.pdf")).toEqual(new Uint8Array([2]))
  expect(await readdir(root)).toEqual(["a.pdf"])
})

test("get rejects for a key with nothing stored", async () => {
  const store = await FileStorage.local(root)
  await expect(store.get("missing.pdf")).rejects.toThrow()
})

test("rejects keys that would escape the root", async () => {
  const store = await FileStorage.local(join(root, "files"))
  for (const key of ["../outside.pdf", "a/../../outside.pdf", "/etc/passwd", ""]) {
    await expect(store.put(key, new Uint8Array([1]))).rejects.toThrow("Invalid storage key")
  }
  expect(await readdir(root)).toEqual(["files"])
})

test("creates the root when it does not exist", async () => {
  await FileStorage.local(join(root, "new", "dir"))
  expect(await readdir(join(root, "new"))).toEqual(["dir"])
})
