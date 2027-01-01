import { describe, expect, test } from "bun:test"

import { null_ } from "valibot"

import { getRandomElement, isDefined, narrowOrThrow } from "../../../src/utils/helpers.ts"
import { validate } from "../../../src/utils/schemas.ts"

// * NOTE: only covers code not under test

describe("index", (): void => {
  test("validate - null", (): void => {
    expect(validate(null, null_())).toBeNull()
  })

  test("getRandomElement - undefined", (): void => {
    expect(getRandomElement([])).toBeUndefined()
  })

  test("isDefined - primitive", (): void => {
    expect(isDefined(0)).toBeTrue()
  })

  test("narrowOrThrow - throw", (): void => {
    expect((): never => narrowOrThrow(null, "Missing")).toThrow("Missing")
  })
})
