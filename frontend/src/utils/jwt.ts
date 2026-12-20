import { type Optional } from "@postfmly/types"

import { isDefined } from "./helpers.ts"

/**
 * Get request headers
 * @remarks Includes Bearer JWT when authenticated
 * @param token JWT token
 * @returns Request {@link https://developer.mozilla.org/en-US/docs/Web/API/Headers headers}
 */
const getHeaders = (token: Optional<string>): Headers => {
  const t = token?.trim()

  return new Headers({
    ...(isDefined(t) && { Authorization: `Bearer ${t}` }),
    "Content-Type": "application/json"
  } satisfies HeadersInit)
}

export { getHeaders }
