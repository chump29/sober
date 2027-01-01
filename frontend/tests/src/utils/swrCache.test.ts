import { beforeEach, describe, expect, spyOn, test } from "bun:test"

import { fakerEN_US as fake } from "@faker-js/faker"

import { SWR_CACHE_KEY } from "../../../src/constants/ui.ts"
import { localStorageCacheProvider } from "../../../src/utils/swrCache.ts"

beforeEach((): void => {
  localStorage.clear()
})

describe("swrCache", (): void => {
  test("hydrates valid entries from localStorage and ignores invalid JSON or schema", (): void => {
    const key = fake.lorem.word()

    const value = { name: fake.person.firstName() }

    localStorage.setItem(SWR_CACHE_KEY, JSON.stringify([[key, value]]))

    const cache = localStorageCacheProvider()

    expect(cache.get(key)).toStrictEqual({ data: value })

    localStorage.setItem(SWR_CACHE_KEY, `{${fake.lorem.word()}`)

    expect(localStorageCacheProvider().get(key)).toBeUndefined()

    localStorage.setItem(SWR_CACHE_KEY, JSON.stringify({ [fake.lorem.word()]: fake.lorem.word() }))

    expect(localStorageCacheProvider().get(key)).toBeUndefined()
  })

  test("persists non-internal entries on visibilitychange, pageshow, and pagehide", (): void => {
    const cache = localStorageCacheProvider()

    const firstKey = `$swr$#substances#${fake.string.alphanumeric(10)}`

    const firstValue = [{ id: fake.number.int({ min: 1 }) }]

    const secondKey = `$swr$#user#${fake.string.alphanumeric(10)}`

    const secondValue = { name: fake.person.firstName() }

    cache.set(firstKey, { data: firstValue })

    cache.set(`$inf$${fake.lorem.word()}`, { data: fake.lorem.sentence() })

    cache.set(fake.lorem.word(), { data: undefined })

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" })

    document.dispatchEvent(new Event("visibilitychange"))

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBeNull()

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" })

    document.dispatchEvent(new Event("visibilitychange"))

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(JSON.stringify([[firstKey, firstValue]]))

    cache.set(secondKey, { data: secondValue })

    globalThis.window.dispatchEvent(new Event("pagehide"))

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(JSON.stringify([[firstKey, firstValue]]))

    globalThis.window.dispatchEvent(new Event("pageshow"))

    globalThis.window.dispatchEvent(new Event("pagehide"))

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(
      JSON.stringify([
        [firstKey, firstValue],
        [secondKey, secondValue]
      ])
    )
  })

  test("logs error and does not throw when localStorage.setItem fails", (): void => {
    const cache = localStorageCacheProvider()

    cache.set(fake.lorem.word(), { data: { name: fake.person.firstName() } })

    const setItemSpy = spyOn(localStorage, "setItem").mockImplementationOnce((): never => {
      throw new DOMException(fake.lorem.word())
    })

    expect((): void => {
      globalThis.window.dispatchEvent(new Event("pagehide"))
    }).not.toThrow()

    setItemSpy.mockRestore()
  })

  test("returns an empty Map when window is undefined", (): void => {
    const originalWindow = globalThis.window

    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: undefined
      })

      const cache = localStorageCacheProvider()

      expect(cache).toBeInstanceOf(Map)
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow
      })
    }
  })
})
