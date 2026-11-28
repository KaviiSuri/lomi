export * as FileStorage from "./file-storage"

export { local } from "./file-storage/local"

/**
 * Port for storing uploaded PDFs. Core code depends on this, never on a disk or bucket.
 * Adapters: local disk (a Docker volume) now; S3 later.
 */
export type Store = {
  /** Stores `bytes` under `key`, replacing anything there. Readers never see a partial file. */
  put(key: string, bytes: Uint8Array): Promise<void>
  /** Returns the bytes stored under `key`. Rejects when there are none. */
  get(key: string): Promise<Uint8Array>
}
