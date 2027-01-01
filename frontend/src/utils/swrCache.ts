import { error } from "@postfmly/logger"
import { type Nullable } from "@postfmly/types"

import { type Cache, type State } from "swr"
import { array, type InferOutput, safeParse, string, tuple, unknown } from "valibot"

import { SWR_CACHE_KEY } from "../constants/ui.ts"
import { isDefined } from "./helpers.ts"

const CacheEntriesSchema = array(tuple([string(), unknown()]))

type StoredEntry = InferOutput<typeof CacheEntriesSchema>[number]
type CacheEntry = [string, State<unknown, unknown>]

const parseStoredEntries = (raw: Nullable<string>): CacheEntry[] => {
  if (!isDefined(raw)) {
    return []
  }

  try {
    const result = safeParse(CacheEntriesSchema, JSON.parse(raw))

    if (!result.success) {
      return []
    }

    return result.output.map(([key, value]): CacheEntry => [key, { data: value }])
  } catch {
    return []
  }
}

const localStorageCacheProvider = (): Cache<unknown> => {
  if (typeof globalThis.window === "undefined") {
    return new Map()
  }

  const map = new Map<string, State<unknown, unknown>>(parseStoredEntries(localStorage.getItem(SWR_CACHE_KEY)))

  const persistCache = (): void => {
    try {
      const entries: StoredEntry[] = []

      for (const [key, value] of map.entries()) {
        const isMetadataKey =
          key.startsWith("$inf$") || key.startsWith("$sub$") || key.startsWith("$req$") || key.startsWith("$err$")

        if (!isMetadataKey && value.data !== undefined) {
          entries.push([key, value.data])
        }
      }

      localStorage.setItem(SWR_CACHE_KEY, JSON.stringify(entries))
    } catch (e: unknown) {
      error("[SWR Cache] Failed to persist cache to localStorage:", e)
    }
  }

  const originalSet = map.set.bind(map)
  map.set = (key: string, value: State<unknown, unknown>): typeof map => {
    const result = originalSet(key, value)

    persistCache()

    return result
  }

  const originalDelete = map.delete.bind(map)
  map.delete = (key: string): boolean => {
    const result = originalDelete(key)

    persistCache()

    return result
  }

  return map
}

export { localStorageCacheProvider }
