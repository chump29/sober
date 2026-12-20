import { type Endpoint } from "../constants/endpoints.ts"

type DynamicEndpoint<
  TPath extends string,
  TValue extends string = `${number}`
> = TPath extends `${infer Prefix}{${string}}${infer Suffix}` ? `${Prefix}${TValue}${Suffix}` : TPath

type ApiEndpoint = DynamicEndpoint<Endpoint>

type DynamicEndpointRoute = Extract<Endpoint, `${string}{${string}}${string}`>

export { type ApiEndpoint, type DynamicEndpointRoute }
