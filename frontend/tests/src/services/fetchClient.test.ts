import { beforeEach, describe, expect, test } from "bun:test"

import { fakerEN_US as fake } from "@faker-js/faker"
import { default as fetchMock } from "jest-fetch-mock"
import { match } from "ts-pattern"
import { strictObject, string } from "valibot"

import { fetchClient } from "../../../src/services/fetchClient.ts"
import { Endpoint, HttpMethod } from "../../../src/utils/index.ts"
import { BooleanSchema, type IForgot } from "../../../src/utils/schemas.ts"
import { HttpStatus } from "../utils/helpers.ts"

const ResponseSchema = strictObject({
  message: string()
})

type ResponseMode = "created" | "empty" | "error" | "json" | "ok"

let mode: ResponseMode = "empty"

const fetch = fetchMock.enableMocks().mockResponse(
  (): Response =>
    match<ResponseMode, Response>(mode)
      .with("created", () => new Response(null, { status: HttpStatus.CREATED }))
      .with("empty", () => new Response(" "))
      .with("error", () => new Response(null, { status: HttpStatus.IM_A_TEAPOT, statusText: "Teapot" }))
      .with("json", () => Response.json({ message: "ok" }))
      .with("ok", () => new Response(null, { status: HttpStatus.OK }))
      .exhaustive()
)

const deleteRegex = /\/api\/substances\/delete\/1$/v

beforeEach((): void => {
  mode = "empty"
})

describe("fetchClient", (): void => {
  test("returns null when settings are invalid", async (): Promise<void> => {
    const result = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        id: -1,
        method: HttpMethod.GET,
        token: fake.internet.jwt()
      },
      ResponseSchema
    )

    expect(result).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  test("returns null when response text is empty", async (): Promise<void> => {
    mode = "empty"

    const result = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        method: HttpMethod.GET,
        token: fake.internet.jwt()
      },
      ResponseSchema
    )

    expect(result).toBeNull()
  })

  test("returns null when response is not ok", async (): Promise<void> => {
    mode = "error"

    const result = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        method: HttpMethod.GET,
        token: fake.internet.jwt()
      },
      ResponseSchema
    )

    expect(result).toBeNull()
  })

  test("returns null when schema is omitted", async (): Promise<void> => {
    mode = "ok"

    const result = await fetchClient({
      endpoint: Endpoint.Evict,
      method: HttpMethod.GET,
      token: fake.internet.jwt()
    })

    expect(result).toBeNull()
  })

  test("returns true when delete substance succeeds", async (): Promise<void> => {
    mode = "ok"

    const result = await fetchClient(
      {
        endpoint: Endpoint.DeleteSubstance,
        id: 1,
        method: HttpMethod.DELETE,
        token: fake.internet.jwt()
      },
      BooleanSchema
    )

    expect(result).toBe(true)
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(deleteRegex), expect.anything())
  })

  test("returns true when forgot endpoint succeeds", async (): Promise<void> => {
    mode = "ok"

    const result = await fetchClient(
      {
        body: { email: fake.internet.email() } satisfies IForgot,
        endpoint: Endpoint.Forgot,
        method: HttpMethod.POST
      },
      BooleanSchema
    )

    expect(result).toBe(true)
  })

  test("parses and validates JSON response", async (): Promise<void> => {
    mode = "json"

    const result = await fetchClient(
      {
        endpoint: Endpoint.Version,
        method: HttpMethod.GET
      },
      ResponseSchema
    )

    expect(result).toStrictEqual({ message: "ok" })
  })
})
