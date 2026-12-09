import { type Nullable, type Nullish, type Optional } from "@postfmly/types"

import { type SWRMutationResponse, default as useSWRMutation } from "swr/mutation"

import { fetchClient } from "../services/fetchClient.ts"
import { Endpoint, HttpMethod } from "../utils/index.ts"
import { type IFetchClientSettings } from "../utils/interfaces/IFetchClientSettings.ts"
import { type ISubstance, SubstanceSchema } from "../utils/interfaces/ISubstance.ts"
import { BooleanSchema, type IUpdateUser, type IUser, UserSchema } from "../utils/schemas.ts"

type SubstanceKey = readonly [typeof Endpoint.Substances, string]
type UserKey = readonly [typeof Endpoint.User, string]

const addSubstanceFetcher = async (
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

const updateSubstanceFetcher = async (
  [, token]: SubstanceKey,
  { arg: substance }: { arg: ISubstance }
): Promise<Nullable<ISubstance>> =>
  await fetchClient(
    {
      body: substance,
      endpoint: Endpoint.UpdateSubstance,
      id: substance.id,
      method: HttpMethod.PUT,
      token
    } satisfies IFetchClientSettings,
    SubstanceSchema
  )

const deleteSubstanceFetcher = async (
  [, token]: SubstanceKey,
  { arg: id }: { arg: number }
): Promise<Nullable<number>> => {
  const isDeleted = await fetchClient(
    {
      endpoint: Endpoint.DeleteSubstance,
      id,
      method: HttpMethod.DELETE,
      token
    } satisfies IFetchClientSettings,
    BooleanSchema
  )

  return isDeleted ? id : null
}

const updateUserFetcher = async ([, token]: UserKey, { arg: user }: { arg: IUpdateUser }): Promise<Nullable<IUser>> =>
  await fetchClient(
    {
      body: user,
      endpoint: Endpoint.UpdateUser,
      method: HttpMethod.PUT,
      token
    } satisfies IFetchClientSettings,
    UserSchema
  )

export const useAddSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, ISubstance> => {
  const key: Nullable<SubstanceKey> = token ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, addSubstanceFetcher, {
    revalidate: false,
    populateCache: (added: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      added ? [...current, added] : current
  })
}

export const useUpdateSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<ISubstance>, Error, Nullable<SubstanceKey>, ISubstance> => {
  const key: Nullable<SubstanceKey> = token ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, updateSubstanceFetcher, {
    revalidate: false,
    populateCache: (updated: Nullable<ISubstance>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      updated ? current.map((s: ISubstance): ISubstance => (s.id === updated.id ? updated : s)) : current
  })
}

export const useDeleteSubstance = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<number>, Error, Nullable<SubstanceKey>, number> => {
  const key: Nullable<SubstanceKey> = token ? [Endpoint.Substances, token] : null

  return useSWRMutation(key, deleteSubstanceFetcher, {
    revalidate: false,
    populateCache: (deletedId: Nullable<number>, current: Optional<ISubstance[]> = []): ISubstance[] =>
      deletedId === null ? current : current.filter((s: ISubstance): boolean => s.id !== deletedId)
  })
}

export const useUpdateUser = (
  token: Nullable<string>
): SWRMutationResponse<Nullable<IUser>, Error, Nullable<UserKey>, IUpdateUser> => {
  const key: Nullable<UserKey> = token ? [Endpoint.User, token] : null

  return useSWRMutation<Nullable<IUser>, Error, Nullable<UserKey>, IUpdateUser, Nullable<IUser>>(
    key,
    updateUserFetcher,
    {
      revalidate: false,
      populateCache: (updated: Nullable<IUser>, current: Nullish<IUser>): Nullable<IUser> => updated ?? current ?? null
    }
  )
}
