import { type InferOutput, optional, strictObject, union } from "valibot"

import {
  EndpointSchema,
  ForgotSchema,
  IdSchema,
  LoginSchema,
  MethodSchema,
  RegisterSchema,
  ResetSchema,
  StringSchema,
  UpdateStreakSchema,
  UpdateUserSchema
} from "../schemas.ts"
import { SubstanceSchema } from "./ISubstance.ts"

/** Validate an {@link IFetchClientSettings} object */
const FetchClientSettingsSchema = strictObject({
  body: optional(
    union([
      ForgotSchema,
      LoginSchema,
      RegisterSchema,
      ResetSchema,
      SubstanceSchema,
      UpdateUserSchema,
      UpdateStreakSchema
    ])
  ),
  endpoint: EndpointSchema,
  id: optional(IdSchema),
  method: MethodSchema,
  token: optional(StringSchema)
})

type FetchClientSettingsSchema = typeof FetchClientSettingsSchema

/** Interface for {@link FetchClientSettingsSchema} */
type IFetchClientSettings = InferOutput<FetchClientSettingsSchema>

export { FetchClientSettingsSchema, type IFetchClientSettings }
