import { type ValueOf } from "@postfmly/types"

/** Endpoints */
const Endpoint = {
  AddSubstance: "substances/add",
  DeleteSubstance: "substances/delete",
  Evict: "user/evict",
  Forgot: "auth/forgot",
  Login: "auth/login",
  Register: "auth/register",
  Reset: "auth/reset",
  ResetSubstance: "substances/reset",
  Substances: "substances",
  UpdateStreak: "substances/update/{id}/streak",
  UpdateSubstance: "substances/update",
  UpdateUser: "user/update",
  User: "user",
  Version: "version"
} as const

type Endpoint = ValueOf<typeof Endpoint>

/** Placeholder regex */
const RE_PLACEHOLDER = /\{[^\}]+\}/v

/** {@link https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods HTTP request methods} */
const HttpMethod = {
  DELETE: "DELETE",
  GET: "GET",
  HEAD: "HEAD",
  PATCH: "PATCH",
  POST: "POST",
  PUT: "PUT"
} as const

export { Endpoint, HttpMethod, RE_PLACEHOLDER }
