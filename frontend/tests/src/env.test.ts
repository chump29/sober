// biome-ignore-all lint/nursery/useLowercaseTestTitle: using env names

import { describe, expect, test } from "bun:test"

import { env } from "../../src/env.ts"

describe("env", (): void => {
  test("API_TIMEOUT", (): void => {
    expect(env.API_TIMEOUT).toBeNumber()

    expect(env.API_TIMEOUT).toBeGreaterThan(0)
  })

  test("API_URL", (): void => {
    expect(env.API_URL).toBeString()

    expect(env.API_URL).toHaveLength(0)
  })

  test("DEBUG", (): void => {
    expect(env.DEBUG).toBeBoolean()

    expect(env.DEBUG).toBeTrue() // * NOTE: set in .env.test
  })

  test("TEST_FULL", (): void => {
    expect(env.TEST_FULL).toBeBoolean()
  })

  test("TITLE", (): void => {
    expect(env.TITLE).toBeString()

    expect(env.TITLE.length).toBeGreaterThan(0)
  })

  test("throws when required environment variables are missing", async (): Promise<void> => {
    const originalTitle = import.meta.env["VITE_TITLE"]

    const invalidEnvModule = "../../src/env.ts?invalid"

    try {
      Reflect.deleteProperty(import.meta.env, "VITE_TITLE")

      await expect(import(invalidEnvModule)).rejects.toThrow("Could not parse environment variables")
    } finally {
      import.meta.env["VITE_TITLE"] = originalTitle
    }
  })

  test("getTitle splits title into first word and remainder", (): void => {
    const [first, rest] = env.getTitle()

    expect(first).toBeString()
    expect(first.length).toBeGreaterThan(0)
    expect(rest).toBeString()
  })
})
