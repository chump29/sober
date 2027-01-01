import { beforeEach, describe, expect, spyOn, test } from "bun:test"

import { fakerEN_US as fake } from "@faker-js/faker"

import { SWR_CACHE_KEY } from "../../../src/constants/ui.ts"
import { localStorageCacheProvider } from "../../../src/utils/swrCache.ts"

beforeEach((): void => {
  localStorage.clear()
})

describe("localStorageCacheProvider", (): void => {
  test("returns an empty Map when window is undefined", (): void => {
    const originalWindow = globalThis.window

    try {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: undefined
      })

      expect(localStorageCacheProvider()).toBeInstanceOf(Map)
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow
      })
    }
  })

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

  test("persists non-metadata entries immediately on set and delete", (): void => {
    const cache = localStorageCacheProvider()

    const firstKey = `@"substances","${fake.string.alphanumeric(10)}",`

    const firstValue = [{ id: fake.number.int({ min: 1 }) }]

    const secondKey = `@"user","${fake.string.alphanumeric(10)}",`

    const secondValue = { name: fake.person.firstName() }

    cache.set(firstKey, { data: firstValue })

    cache.set(`$inf$${fake.lorem.word()}`, { data: fake.lorem.sentence() })

    cache.set(`$sub$${fake.lorem.word()}`, { data: fake.lorem.sentence() })

    cache.set(`$req$${fake.lorem.word()}`, { data: fake.lorem.sentence() })

    cache.set(`$err$${fake.lorem.word()}`, { data: fake.lorem.sentence() })

    cache.set(fake.lorem.word(), { data: undefined })

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(JSON.stringify([[firstKey, firstValue]]))

    cache.set(secondKey, { data: secondValue })

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(
      JSON.stringify([
        [firstKey, firstValue],
        [secondKey, secondValue]
      ])
    )

    cache.delete(firstKey)

    expect(localStorage.getItem(SWR_CACHE_KEY)).toBe(JSON.stringify([[secondKey, secondValue]]))
  })

  test("logs error and does not throw when localStorage.setItem fails", (): void => {
    const cache = localStorageCacheProvider()

    const setItemSpy = spyOn(localStorage, "setItem").mockImplementationOnce((): never => {
      throw new DOMException(fake.lorem.word())
    })

    expect((): void => {
      cache.set(fake.lorem.word(), { data: { name: fake.person.firstName() } })
    }).not.toThrow()

    setItemSpy.mockRestore()
  })
})
