import { type Optional } from "@postfmly/types"

import { isDefined } from "./index.ts"

/**
 * Get request headers
 * @summary Includes Bearer JWT when authenticated
 * @param token JWT token
 * @returns Request {@link https://developer.mozilla.org/en-US/docs/Web/API/Headers headers}
 */
export const getHeaders = (token: Optional<string>): Headers => {
  const t = token?.trim()

  return new Headers({
    ...(isDefined(t) && { Authorization: `Bearer ${t}` }),
    "Content-Type": "application/json"
  } satisfies HeadersInit)
}
