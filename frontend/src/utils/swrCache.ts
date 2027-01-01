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

let listenerController: Nullable<AbortController> = null

const localStorageCacheProvider = (): Cache<unknown> => {
  if (typeof globalThis.window === "undefined") {
    return new Map()
  }

  const map = new Map<string, State<unknown, unknown>>(parseStoredEntries(localStorage.getItem(SWR_CACHE_KEY)))

  let isCacheSaved = false

  const persistCache = (): void => {
    try {
      const entries: StoredEntry[] = []

      for (const [key, value] of map.entries()) {
        const isValidDataKey = !key.startsWith("$") || key.startsWith("$swr$")

        if (isValidDataKey && value.data !== undefined) {
          entries.push([key, value.data])
        }
      }

      localStorage.setItem(SWR_CACHE_KEY, JSON.stringify(entries))

      isCacheSaved = true
    } catch (e: unknown) {
      error("[SWR Cache] Failed to persist cache to localStorage:", e)
    }
  }

  listenerController?.abort()

  listenerController = new AbortController()

  const { signal } = listenerController

  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.visibilityState === "hidden") {
        if (!isCacheSaved) {
          persistCache()
        }
      } else {
        isCacheSaved = false
      }
    },
    { signal }
  )

  window.addEventListener(
    "pagehide",
    (): void => {
      if (!isCacheSaved) {
        persistCache()
      }
    },
    { signal }
  )

  window.addEventListener(
    "pageshow",
    () => {
      isCacheSaved = false
    },
    { signal }
  )

  return map
}

export { localStorageCacheProvider }
