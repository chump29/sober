import { type Nullable, type Nullish, type Optional } from "@postfmly/types"

import { type SWRMutationResponse, default as useSWRMutation } from "swr/mutation"

import { fetchClient } from "../services/fetchClient.ts"
import { Endpoint, HttpMethod, isDefined } from "../utils/index.ts"
import { type IFetchClientSettings } from "../utils/interfaces/IFetchClientSettings.ts"
import { type ISubstance, SubstanceSchema } from "../utils/interfaces/ISubstance.ts"
import {
  BooleanSchema,
  type IUpdateStreak,
  type IUpdateUser,
  type IUser,
  resolveEndpoint,
  UserSchema
} from "../utils/schemas.ts"

type SubstanceKey = readonly [typeof Endpoint.Substances, string]
type UserKey = readonly [typeof Endpoint.User, string]

const addSubstance = async (
  [, token]: SubstanceKey,
  { arg: substance }: { arg: ISubstance }
): Promise<Nullable<ISubstance>> =>
  await fetchClient(
    {
      body: substance,
      endpoint: Endpoint.AddSubstance,
      method: HttpMethod.POST,
      token
    } satisfies IFetchClientSettings,
    SubstanceSchema
  )

const updateSubstance = async (
  [, token]: SubstanceKey,
  { arg: substance }: { arg: ISubstance }
): Promise<Nullable<ISubstance>> =>
  await fetchClient(
    {
      body: substance,
      endpoint: Endpoint.UpdateSubstance,
      id: substance.id,
      method: HttpMethod.PATCH,
      token
    } satisfies IFetchClientSettings,
    SubstanceSchema
  )

const resetSubstance = async ([, token]: SubstanceKey, { arg: id }: { arg: number }): Promise<Nullable<ISubstance>> =>
  await fetchClient(
    {
      endpoint: Endpoint.ResetSubstance,
      id,
      method: HttpMethod.PATCH,
      token
    } satisfies IFetchClientSettings,
    SubstanceSchema
  )

const updateStreak = async (
  [, token]: SubstanceKey,
  { arg: { id, startDate } }: { arg: IUpdateStreak }
): Promise<Nullable<ISubstance>> =>
  await fetchClient(
    {
      body: { startDate } satisfies IUpdateStreak,
      endpoint: resolveEndpoint(Endpoint.UpdateStreak, id ?? 0),
      method: HttpMethod.PATCH,
      token
    } satisfies IFetchClientSettings,
    SubstanceSchema
  )

const deleteSubstance = async ([, token]: SubstanceKey, { arg: id }: { arg: number }): Promise<Nullable<number>> => {
  const isDeleted = await fetchClient(
    {
      endpoint: Endpoint.DeleteSubstance,
      id,
      method: HttpMethod.DELETE,
      token
    } satisfies IFetchClientSettings,
    BooleanSchema
  )

  return isDeleted === true ? id : null
}

const updateUser = async ([, token]: UserKey, { arg: user }: { arg: IUpdateUser }): Promise<Nullable<IUser>> =>
  await fetchClient(
    {
      body: user,
      endpoint: Endpoint.UpdateUser,
      method: HttpMethod.PATCH,
      token
    } satisfies IFetchClientSettings,
    UserSchema
  )

export const useAddSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, ISubstance> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, addSubstance, {
    revalidate: false,
    populateCache: (added: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      added === null ? current : [...current, added]
  })
}

export const useUpdateSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, ISubstance> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, updateSubstance, {
    revalidate: false,
    populateCache: (updated: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      updated === null ? current : current.map((s: ISubstance): ISubstance => (s.id === updated.id ? updated : s))
  })
}

export const useDeleteSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<number>, Error, Nullable<SubstanceKey>, number> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, deleteSubstance, {
    revalidate: false,
    populateCache: (deletedId: Nullable<number>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      deletedId === null ? current : current.filter((s: ISubstance): boolean => s.id !== deletedId)
  })
}

export const useUpdateUser = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<IUser>, Error, Nullable<UserKey>, IUpdateUser> => {
  const key: Nullable<UserKey> = isDefined(token) ? [Endpoint.User, token] : null

  return useSWRMutation<Nullable<IUser>, Error, Nullable<UserKey>, IUpdateUser, Nullable<IUser>>(key, updateUser, {
    revalidate: false,
    populateCache: (updated: Nullable<IUser>, current: Nullish<IUser>): Nullable<IUser> => updated ?? current ?? null
  })
}

export const useResetSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, number> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, resetSubstance, {
    revalidate: false,
    populateCache: (updated: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      updated === null ? current : current.map((s: ISubstance): ISubstance => (s.id === updated.id ? updated : s))
  })
}

export const useUpdateStreak = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, IUpdateStreak> => {
  const key: Nullable<SubstanceKey> = isDefined(token) ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, updateStreak, {
    revalidate: false,
    populateCache: (updated: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      updated === null ? current : current.map((s: ISubstance): ISubstance => (s.id === updated.id ? updated : s))
  })
}
