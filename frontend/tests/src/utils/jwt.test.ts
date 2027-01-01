import { describe, expect, test } from "bun:test"

import { fakerEN_US as fake } from "@faker-js/faker"

import { EMPTY } from "../../../src/constants/shared.ts"
import { getHeaders } from "../../../src/utils/jwt.ts"

describe("jwt", (): void => {
  test("includes Bearer token when provided and trims whitespace", (): void => {
    const token = fake.internet.jwt()

    const headers = getHeaders(`  ${token}  `)

    expect(headers.get("Authorization")).toBe(`Bearer ${token}`)
    expect(headers.get("Content-Type")).toBe("application/json")
  })

  test("omits Authorization header when token is undefined or blank", (): void => {
    for (const token of [undefined, EMPTY, "   "]) {
      const headers = getHeaders(token)

      expect(headers.has("Authorization")).toBeFalse()
      expect(headers.get("Content-Type")).toBe("application/json")
    }
  })
})
