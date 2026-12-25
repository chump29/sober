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

    expect(env.DEBUG).toBeFalse()
  })

  test("TEST_FULL", (): void => {
    expect(env.TEST_FULL).toBeBoolean()
  })

  test("TITLE", (): void => {
    expect(env.TITLE).toBeString()

    expect(env.TITLE.length).toBeGreaterThan(0)
  })
})
