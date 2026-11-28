import { randomUUID } from "node:crypto"
import { access, constants, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname, relative, resolve, sep } from "node:path"
import type { Store } from "../file-storage"

/**
 * FileStorage on the local filesystem under `root`. Creates `root` and fails fast if it is not writable,
 * so a misconfigured volume shows up at startup rather than on the first upload.
 */
export async function local(root: string): Promise<Store> {
  const base = resolve(root)
  await mkdir(base, { recursive: true })
  await access(base, constants.W_OK)

  const pathOf = (key: string) => {
    const path = resolve(base, key)
    const inside = relative(base, path)
    if (!key || inside === "" || inside === ".." || inside.startsWith(`..${sep}`)) {
      throw new Error(`Invalid storage key: ${JSON.stringify(key)}`)
    }
    return path
  }

  return {
    async put(key, bytes) {
      const path = pathOf(key)
      await mkdir(dirname(path), { recursive: true })
      // Write beside the target, then rename: a crash mid-write never leaves a truncated file under `key`.
      const temp = `${path}.${randomUUID()}.tmp`
      try {
        await writeFile(temp, bytes)
        await rename(temp, path)
      } catch (err) {
        await rm(temp, { force: true })
        throw err
      }
    },
    async get(key) {
      return new Uint8Array(await readFile(pathOf(key)))
    },
  }
}
