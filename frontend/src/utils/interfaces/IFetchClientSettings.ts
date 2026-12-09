import { type InferInput, optional, strictObject, union } from "valibot"

import {
  EndpointSchema,
  ForgotSchema,
  IdSchema,
  LoginSchema,
  MethodSchema,
  RegisterSchema,
  ResetSchema,
  StringSchema,
  UpdateUserSchema
} from "../schemas.ts"
import { SubstanceSchema } from "./ISubstance.ts"

/** Validate an {@link IFetchClientSettings} object */
const FetchClientSettingsSchema = strictObject({
  body: optional(union([ForgotSchema, LoginSchema, RegisterSchema, ResetSchema, SubstanceSchema, UpdateUserSchema])),
  endpoint: EndpointSchema,
  id: optional(IdSchema),
  method: MethodSchema,
  token: optional(StringSchema)
})

type FetchClientSettingsSchema = typeof FetchClientSettingsSchema

/** Interface for {@link FetchClientSettingsSchema} */
type IFetchClientSettings = InferInput<FetchClientSettingsSchema>

export { FetchClientSettingsSchema, type IFetchClientSettings }
