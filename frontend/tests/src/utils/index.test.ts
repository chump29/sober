import { describe, expect, test } from "bun:test"

import { null_ } from "valibot"

import { getRandomElement, isDefined, validate } from "../../../src/utils/index.ts"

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
})
