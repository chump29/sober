import { beforeEach, describe, expect, mock, test } from "bun:test"

import { fakerEN_US as fake } from "@faker-js/faker"
import { match } from "ts-pattern"
import { strictObject, string } from "valibot"

import { Endpoint, HttpMethod } from "../../../src/constants/endpoints.ts"
import { fetchClient } from "../../../src/services/fetchClient.ts"
import { BooleanSchema, type Forgot } from "../../../src/utils/schemas.ts"
import { HttpStatus } from "../utils/helpers.ts"

const ResponseSchema = strictObject({
  message: string()
})

type ResponseMode = "empty" | "error" | "json" | "ok"

let mode: ResponseMode = "empty"

let jsonMessage = fake.lorem.word()

const fetchMock = mock(async (): Promise<Response> => {
  await Promise.resolve()

  return match(mode)
    .returnType<Response>()
    .with("empty", () => new Response(" "))
    .with("error", () => new Response(null, { status: HttpStatus.IM_A_TEAPOT, statusText: fake.lorem.word() }))
    .with("json", () => Response.json({ message: jsonMessage }))
    .with("ok", () => new Response(null, { status: HttpStatus.OK }))
    .exhaustive()
})

globalThis.fetch = Object.assign(fetchMock, {
  preconnect: fetch.preconnect
})

beforeEach((): void => {
  mode = "empty"
  jsonMessage = fake.lorem.word()
})

describe("fetchClient", (): void => {
  test("returns null when settings are invalid", async (): Promise<void> => {
    const result = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        id: -fake.number.int({ max: 100, min: 1 }),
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

    const id = fake.number.int({ max: 100, min: 1 })

    const result = await fetchClient(
      {
        endpoint: Endpoint.DeleteSubstance,
        id,
        method: HttpMethod.DELETE,
        token: fake.internet.jwt()
      },
      BooleanSchema
    )

    expect(result).toBeTrue()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`/api/substances/delete/${id}$`, "v")),
      expect.anything()
    )
  })

  test("returns true when forgot endpoint succeeds", async (): Promise<void> => {
    mode = "ok"

    const body: Forgot = { email: fake.internet.email() }

    const result = await fetchClient(
      {
        body,
        endpoint: Endpoint.Forgot,
        method: HttpMethod.POST
      },
      BooleanSchema
    )

    expect(result).toBeTrue()
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`/api/${Endpoint.Forgot}$`, "v")),
      expect.objectContaining({
        body: JSON.stringify(body),
        method: HttpMethod.POST
      })
    )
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

    expect(result).toStrictEqual({ message: jsonMessage })
  })
})
