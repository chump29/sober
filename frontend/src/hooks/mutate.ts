import { type Nullable, type Nullish, type Optional } from "@postfmly/types"

import { type SWRMutationResponse, default as useSWRMutation } from "swr/mutation"

import { Endpoint, HttpMethod } from "../constants/endpoints.ts"
import { fetchClient } from "../services/fetchClient.ts"
import { resolveEndpoint } from "../utils/endpoints.ts"
import { isDefined } from "../utils/helpers.ts"
import {
  BooleanSchema,
  type FetchClientSettings,
  type Substance,
  SubstanceSchema,
  type UpdateStreak,
  type UpdateUser,
  type User,
  UserSchema
} from "../utils/schemas.ts"

type SubstanceKey = Readonly<[typeof Endpoint.Substances, string]>

type UserKey = Readonly<[typeof Endpoint.User, string]>

const addSubstance = async (
  [, token]: SubstanceKey,
  { arg: substance }: { arg: Substance }
): Promise<Nullable<Substance>> =>
  await fetchClient(
    {
      body: substance,
      endpoint: Endpoint.AddSubstance,
      method: HttpMethod.POST,
      token
    } satisfies FetchClientSettings,
    SubstanceSchema
  )

const updateSubstance = async (
  [, token]: SubstanceKey,
  { arg: substance }: { arg: Substance }
): Promise<Nullable<Substance>> =>
  await fetchClient(
    {
      body: substance,
      endpoint: Endpoint.UpdateSubstance,
      id: substance.id,
      method: HttpMethod.PATCH,
      token
    } satisfies FetchClientSettings,
    SubstanceSchema
  )

const resetSubstance = async ([, token]: SubstanceKey, { arg: id }: { arg: number }): Promise<Nullable<Substance>> =>
  await fetchClient(
    {
      endpoint: Endpoint.ResetSubstance,
      id,
      method: HttpMethod.PATCH,
      token
    } satisfies FetchClientSettings,
    SubstanceSchema
  )

const updateStreak = async (
  [, token]: SubstanceKey,
  { arg: { id, startDate } }: { arg: UpdateStreak }
): Promise<Nullable<Substance>> =>
  await fetchClient(
    {
      body: { startDate } satisfies UpdateStreak,
      endpoint: resolveEndpoint(Endpoint.UpdateStreak, id ?? 0),
      method: HttpMethod.PATCH,
      token
    } satisfies FetchClientSettings,
    SubstanceSchema
  )

const deleteSubstance = async ([, token]: SubstanceKey, { arg: id }: { arg: number }): Promise<Nullable<number>> => {
  const isDeleted = await fetchClient(
    {
      endpoint: Endpoint.DeleteSubstance,
      id,
      method: HttpMethod.DELETE,
      token
    } satisfies FetchClientSettings,
    BooleanSchema
  )

  return isDeleted === true ? id : null
}

const updateUser = async ([, token]: UserKey, { arg: user }: { arg: UpdateUser }): Promise<Nullable<User>> =>
  await fetchClient(
    {
      body: user,
      endpoint: Endpoint.UpdateUser,
      method: HttpMethod.PATCH,
      token
    } satisfies FetchClientSettings,
    UserSchema
  )

const useAddSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<Substance>, Error, Nullable<SubstanceKey>, Substance> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, addSubstance, {
    revalidate: false,
    populateCache: (added: Nullable<Substance>, current: Optional<Substance[]> = []): Substance[] =>
      added === null ? current : [...current, added]
  })
}

const useUpdateSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<Substance>, Error, Nullable<SubstanceKey>, Substance> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, updateSubstance, {
    revalidate: false,
    populateCache: (updated: Nullable<Substance>, current: Optional<Substance[]> = []): Substance[] =>
      updated === null ? current : current.map((s: Substance): Substance => (s.id === updated.id ? updated : s))
  })
}

const useDeleteSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<number>, Error, Nullable<SubstanceKey>, number> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, deleteSubstance, {
    revalidate: false,
    populateCache: (deletedId: Nullable<number>, current: Optional<Substance[]> = []): Substance[] =>
      deletedId === null ? current : current.filter((s: Substance): boolean => s.id !== deletedId)
  })
}

const useUpdateUser = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<User>, Error, Nullable<UserKey>, UpdateUser> => {
  const key: Nullable<UserKey> = isDefined(token) ? [Endpoint.User, token] : null

  return useSWRMutation<Nullable<User>, Error, Nullable<UserKey>, UpdateUser, Nullable<User>>(key, updateUser, {
    revalidate: false,
    populateCache: (updated: Nullable<User>, current: Nullish<User>): Nullable<User> => updated ?? current ?? null
  })
}

const useResetSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<Substance>, Error, Nullable<SubstanceKey>, number> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, resetSubstance, {
    revalidate: false,
    populateCache: (updated: Nullable<Substance>, current: Optional<Substance[]> = []): Substance[] =>
      updated === null ? current : current.map((s: Substance): Substance => (s.id === updated.id ? updated : s))
  })
}

const useUpdateStreak = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<Substance>, Error, Nullable<SubstanceKey>, UpdateStreak> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, updateStreak, {
    revalidate: false,
    populateCache: (updated: Nullable<Substance>, current: Optional<Substance[]> = []): Substance[] =>
      updated === null ? current : current.map((s: Substance): Substance => (s.id === updated.id ? updated : s))
  })
}

export { useAddSubstance, useDeleteSubstance, useResetSubstance, useUpdateStreak, useUpdateSubstance, useUpdateUser }
