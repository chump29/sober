import { parse } from "valibot"

import { RE_PLACEHOLDER } from "../constants/endpoints.ts"
import { type ApiEndpoint, type DynamicEndpointRoute } from "../types/endpoints.ts"
import { EndpointSchema } from "./schemas.ts"

/**
 * Resolve dynamic endpoint
 * @param endpoint Endpoint
 * @param id Primary key
 * @returns Resolved endpoint
 */
const resolveEndpoint = (endpoint: DynamicEndpointRoute, id: number): ApiEndpoint =>
  parse(EndpointSchema, endpoint.replace(RE_PLACEHOLDER, String(id)))

export { resolveEndpoint }
