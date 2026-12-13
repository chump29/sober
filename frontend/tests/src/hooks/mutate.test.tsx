// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, test } from "bun:test"

import { type JSX, type ReactNode } from "react"

import { type Nullable } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { act, renderHook, waitFor } from "@testing-library/react"
import { default as dayjs } from "dayjs"
import { default as fetchMock } from "jest-fetch-mock"
import { type Cache, SWRConfig, default as useSWR } from "swr"
import { match, P } from "ts-pattern"
import { array } from "valibot"

import {
  useAddSubstance,
  useDeleteSubstance,
  useResetSubstance,
  useUpdateStreak,
  useUpdateSubstance,
  useUpdateUser
} from "../../../src/hooks/mutate.ts"
import { fetchClient } from "../../../src/services/fetchClient.ts"
import { Endpoint, HttpMethod, validate } from "../../../src/utils/index.ts"
import { type IFetchClientSettings } from "../../../src/utils/interfaces/IFetchClientSettings.ts"
import { type ISubstance, SubstanceSchema } from "../../../src/utils/interfaces/ISubstance.ts"
import { DATETIME_FORMAT, type IUser, UserSchema } from "../../../src/utils/schemas.ts"
import { getSubstance, HttpStatus } from "../utils/helpers.ts"

let initialSubstances: ISubstance[] = []

let apiResponse: Nullable<ISubstance> = null

let initialUser: Nullable<IUser> = null

let userApiResponse: Nullable<IUser> = null

let deleteStatus: number = HttpStatus.OK

let lastRequest: Nullable<Request> = null

const RE_UPDATE_STREAK = /\/substances\/update\/\d+\/streak$/v

const fetch = fetchMock.enableMocks().mockResponse((req: Request): Response => {
  lastRequest = req

  return match<string, Response>(new URL(req.url).pathname)
    .with(P.string.endsWith(Endpoint.Substances), () => Response.json(initialSubstances))
    .with(P.string.endsWith(Endpoint.AddSubstance), () =>
      apiResponse === null
        ? new Response(null, { status: HttpStatus.INTERNAL_SERVER_ERROR })
        : Response.json(apiResponse, { status: HttpStatus.CREATED })
    )
    .with(P.string.includes(Endpoint.ResetSubstance), () =>
      apiResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(apiResponse)
    )
    .with(P.string.regex(RE_UPDATE_STREAK), () =>
      apiResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(apiResponse)
    )
    .with(P.string.includes(Endpoint.UpdateSubstance), () =>
      apiResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(apiResponse)
    )
    .with(P.string.includes(Endpoint.DeleteSubstance), () => new Response(null, { status: deleteStatus }))
    .with(P.string.endsWith(Endpoint.User), () =>
      initialUser === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(initialUser)
    )
    .with(P.string.endsWith(Endpoint.UpdateUser), () =>
      userApiResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(userApiResponse)
    )
    .otherwise((s: string): never => {
      throw new Error(`Invalid API call: ${s}`)
    })
})

const Wrapper = ({ children }: { children: ReactNode }): JSX.Element => (
  <SWRConfig value={{ provider: (): Cache => new Map() }}>{children}</SWRConfig>
)

const substancesFetcher = async ([, jwt]: readonly [typeof Endpoint.Substances, string]): Promise<ISubstance[]> =>
  (await fetchClient(
    {
      endpoint: Endpoint.Substances,
      method: HttpMethod.GET,
      token: jwt
    } satisfies IFetchClientSettings,
    array(SubstanceSchema)
  )) ?? []

const userFetcher = async ([, jwt]: readonly [typeof Endpoint.User, string]): Promise<Nullable<IUser>> =>
  await fetchClient(
    {
      endpoint: Endpoint.User,
      method: HttpMethod.GET,
      token: jwt
    } satisfies IFetchClientSettings,
    UserSchema
  )

const toValidated = (s: ISubstance): ISubstance => {
  const validated = validate(s, SubstanceSchema)
  if (!validated) {
    throw new Error("Invalid test substance")
  }

  return validated
}

let token: string

const createTestUser = (avatarSeed: Nullable<string> = null): IUser => {
  const validated = validate(
    {
      avatarSeed,
      email: fake.internet.email(),
      name: fake.person.firstName(),
      seen: new Date().toISOString(),
      user: token
    },
    UserSchema
  )

  if (!validated) {
    throw new Error("Invalid test user")
  }

  return validated
}

const MISSING_KEY = "Can’t trigger the mutation: missing key."

beforeEach((): void => {
  token = fake.internet.jwt()

  initialSubstances = []
  apiResponse = null

  initialUser = null
  userApiResponse = null

  deleteStatus = HttpStatus.OK

  lastRequest = null
})

describe("mutate hooks", (): void => {
  describe("useAddSubstance", (): void => {
    test("adds substance and appends to existing SWR cache without re-fetching", async (): Promise<void> => {
      const existing = toValidated(getSubstance())

      const created = getSubstance()

      const expectedCreated = toValidated(created)

      initialSubstances = [existing]

      apiResponse = created

      const { result } = renderHook(
        () => ({
          mutation: useAddSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([existing])
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const added = await result.current.mutation.trigger(created)

        expect(added).toStrictEqual(expectedCreated)
      })

      expect(fetch).toHaveBeenCalledTimes(2)
      expect(lastRequest?.url).toContain(`/api/${Endpoint.AddSubstance}`)
      expect(lastRequest?.method).toBe(HttpMethod.POST)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(result.current.swr.data).toStrictEqual([existing, expectedCreated])
    })

    test("initializes cache array when current cache is empty", async (): Promise<void> => {
      const created = getSubstance()

      const expectedCreated = toValidated(created)

      apiResponse = created

      const { result } = renderHook(
        () => ({
          mutation: useAddSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([])
      })

      await act(async (): Promise<void> => {
        await result.current.mutation.trigger(created)
      })

      expect(result.current.swr.data).toStrictEqual([expectedCreated])
    })

    test("preserves existing cache when add fails", async (): Promise<void> => {
      const existing = toValidated(getSubstance())

      initialSubstances = [existing]

      apiResponse = null

      const { result } = renderHook(
        () => ({
          mutation: useAddSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([existing])
      })

      await act(async (): Promise<void> => {
        const added = await result.current.mutation.trigger(getSubstance())

        expect(added).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual([existing])
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useAddSubstance(null), { wrapper: Wrapper })

      expect(result.current.trigger(getSubstance())).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })

  describe("useUpdateSubstance", (): void => {
    test("updates matching substance in SWR cache without re-fetching", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      const second = toValidated(getSubstance())

      const updated: ISubstance = { ...first, name: `${first.name} Updated` }

      const expectedUpdated = toValidated(updated)

      initialSubstances = [first, second]

      apiResponse = updated

      const { result } = renderHook(
        () => ({
          mutation: useUpdateSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first, second])
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger(updated)

        expect(res).toStrictEqual(expectedUpdated)
      })

      expect(fetch).toHaveBeenCalledTimes(2)
      expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${first.id}`)
      expect(lastRequest?.method).toBe(HttpMethod.PATCH)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(result.current.swr.data).toStrictEqual([expectedUpdated, second])
    })

    test("preserves existing cache when update fails", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      initialSubstances = [first]

      apiResponse = null

      const { result } = renderHook(
        () => ({
          mutation: useUpdateSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first])
      })

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger(first)

        expect(res).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual([first])
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useUpdateSubstance(null), { wrapper: Wrapper })

      expect(result.current.trigger(getSubstance())).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })

  describe("useResetSubstance", (): void => {
    test("resets substance and updates matching item in SWR cache without re-fetching", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      const second = toValidated(getSubstance())

      const reset = toValidated({
        ...first,
        streaks: [{ startDate: dayjs().utc().format(DATETIME_FORMAT) }]
      })

      initialSubstances = [first, second]

      apiResponse = reset

      const { result } = renderHook(
        () => ({
          mutation: useResetSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first, second])
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger(first.id ?? 0)

        expect(res).toStrictEqual(reset)
      })

      expect(fetch).toHaveBeenCalledTimes(2)
      expect(lastRequest?.url).toContain(`/api/${Endpoint.ResetSubstance}/${first.id}`)
      expect(lastRequest?.method).toBe(HttpMethod.PATCH)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(result.current.swr.data).toStrictEqual([reset, second])
    })

    test("preserves existing cache when reset fails", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      initialSubstances = [first]

      apiResponse = null

      const { result } = renderHook(
        () => ({
          mutation: useResetSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first])
      })

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger(first.id ?? 0)

        expect(res).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual([first])
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useResetSubstance(null), { wrapper: Wrapper })

      expect(result.current.trigger(1)).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })

  describe("useUpdateStreak", (): void => {
    test("updates streak and replaces matching substance in SWR cache without re-fetching", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      const second = toValidated(getSubstance())

      const THREE = 3

      const newStartDate = dayjs().subtract(THREE, "days").utc().format(DATETIME_FORMAT)

      const updated = toValidated({
        ...first,
        streaks: [{ startDate: newStartDate }]
      })

      initialSubstances = [first, second]

      apiResponse = updated

      const { result } = renderHook(
        () => ({
          mutation: useUpdateStreak(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first, second])
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger({
          id: first.id ?? 0,
          startDate: newStartDate
        })

        expect(res).toStrictEqual(updated)
      })

      expect(fetch).toHaveBeenCalledTimes(2)

      const expectedEndpoint = Endpoint.UpdateStreak.replace("{id}", String(first.id))

      expect(lastRequest?.url).toContain(`/api/${expectedEndpoint}`)
      expect(lastRequest?.method).toBe(HttpMethod.PATCH)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(result.current.swr.data).toStrictEqual([updated, second])
    })

    test("preserves existing cache when streak update fails", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      initialSubstances = [first]

      apiResponse = null

      const { result } = renderHook(
        () => ({
          mutation: useUpdateStreak(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first])
      })

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger({
          id: first.id ?? 0,
          startDate: dayjs().utc().format(DATETIME_FORMAT)
        })

        expect(res).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual([first])
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useUpdateStreak(null), { wrapper: Wrapper })

      expect(
        result.current.trigger({
          id: 1,
          startDate: dayjs().utc().format(DATETIME_FORMAT)
        })
      ).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })

  describe("useDeleteSubstance", (): void => {
    test("deletes substance and removes it from SWR cache without re-fetching", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      const second = toValidated(getSubstance())

      initialSubstances = [first, second]

      deleteStatus = HttpStatus.OK

      const { result } = renderHook(
        () => ({
          mutation: useDeleteSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first, second])
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const deletedId = await result.current.mutation.trigger(first.id ?? 0)

        expect(deletedId).toBe(first.id ?? 0)
      })

      expect(fetch).toHaveBeenCalledTimes(2)
      expect(lastRequest?.url).toContain(`/api/${Endpoint.DeleteSubstance}/${first.id}`)
      expect(lastRequest?.method).toBe(HttpMethod.DELETE)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(result.current.swr.data).toStrictEqual([second])
    })

    test("preserves existing cache when delete fails", async (): Promise<void> => {
      const first = toValidated(getSubstance())

      initialSubstances = [first]

      deleteStatus = HttpStatus.NOT_FOUND

      const { result } = renderHook(
        () => ({
          mutation: useDeleteSubstance(token),
          swr: useSWR([Endpoint.Substances, token], substancesFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual([first])
      })

      await act(async (): Promise<void> => {
        expect(await result.current.mutation.trigger(first.id ?? 0)).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual([first])
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useDeleteSubstance(null), { wrapper: Wrapper })

      expect(result.current.trigger(1)).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })

  describe("useUpdateUser", (): void => {
    test("updates user in SWR cache without re-fetching", async (): Promise<void> => {
      const existing = createTestUser(null)

      const newSeed = crypto.randomUUID().replaceAll("-", "")

      const updated: IUser = { ...existing, avatarSeed: newSeed }

      initialUser = existing

      userApiResponse = updated

      const { result } = renderHook(
        () => ({
          mutation: useUpdateUser(token),
          swr: useSWR([Endpoint.User, token], userFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual(existing)
      })

      expect(fetch).toHaveBeenCalledTimes(1)

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger({ avatarSeed: newSeed })

        expect(res).toStrictEqual(updated)
      })

      expect(fetch).toHaveBeenCalledTimes(2)
      expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateUser}`)
      expect(lastRequest?.method).toBe(HttpMethod.PATCH)
      expect(lastRequest?.headers.get("Authorization")).toBe(`Bearer ${token}`)
      expect(await lastRequest?.json()).toStrictEqual({ avatarSeed: newSeed })
      expect(result.current.swr.data).toStrictEqual(updated)
    })

    test("preserves existing user cache when update fails", async (): Promise<void> => {
      const existing = createTestUser(crypto.randomUUID().replaceAll("-", ""))

      initialUser = existing

      userApiResponse = null

      const { result } = renderHook(
        () => ({
          mutation: useUpdateUser(token),
          swr: useSWR([Endpoint.User, token], userFetcher)
        }),
        { wrapper: Wrapper }
      )

      await waitFor((): void => {
        expect(result.current.swr.data).toStrictEqual(existing)
      })

      await act(async (): Promise<void> => {
        const res = await result.current.mutation.trigger({})

        expect(res).toBeNull()
      })

      expect(result.current.swr.data).toStrictEqual(existing)
    })

    test("does not fetch when token is null", (): void => {
      const { result } = renderHook(() => useUpdateUser(null), { wrapper: Wrapper })

      expect(result.current.trigger({})).rejects.toThrow(MISSING_KEY)
      expect(fetch).not.toHaveBeenCalled()
    })
  })
})
