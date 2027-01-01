import { type Nullable } from "@postfmly/types"

import { type GenericSchema, type InferOutput } from "valibot"

import { Endpoint, HttpMethod } from "../constants/endpoints.ts"
import { EMPTY } from "../constants/shared.ts"
import { env } from "../env.ts"
import { FetchError, handleError } from "../utils/errors.ts"
import { getHeaders } from "../utils/jwt.ts"
import { type FetchClientSettings, FetchClientSettingsSchema, validate } from "../utils/schemas.ts"

const RE_SLASH = /\/+$/v

/**
 * Fetch data from URL
 * @param settings{@link FetchClientSettings}
 * @param schema Validation schema (defines output type) or undefined
 * @returns Validated data or null
 */
const fetchClient = async <S extends GenericSchema>(
  settings: FetchClientSettings,
  schema?: S
): Promise<Nullable<InferOutput<S>>> => {
  const s = validate(settings, FetchClientSettingsSchema)
  if (s === null) {
    return null
  }

  const body =
    s.method === HttpMethod.GET || s.body === undefined || s.body === null ? undefined : JSON.stringify(s.body)

  const config: RequestInit = {
    ...(body !== undefined && { body }),
    headers: getHeaders(s.token),
    method: s.method,
    signal: AbortSignal.timeout(env.API_TIMEOUT)
  }

  let endpoint = `${env.API_URL.replace(RE_SLASH, EMPTY)}/`
  if (s.endpoint !== Endpoint.Version) {
    endpoint += "api/"
  }
  endpoint += s.endpoint
  if (s.id !== undefined) {
    endpoint += `/${s.id}`
  }

  try {
    const response = await fetch(endpoint, config)

    if (!response.ok) {
      throw new FetchError(response)
    }

    if (schema === undefined) {
      // fire-and-forget
      return null
    }

    if (s.endpoint === Endpoint.DeleteSubstance || s.endpoint === Endpoint.Forgot || s.endpoint === Endpoint.Reset) {
      return validate(true, schema)
    }

    const text = (await response.text()).trim()

    if (text.length === 0) {
      return null
    }

    return validate(JSON.parse(text), schema)
  } catch (e: unknown) {
    handleError(e)

    return null
  }
}

export { fetchClient }
