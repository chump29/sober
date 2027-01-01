import { printVars } from "@postfmly/logger"

import { type InferOutput, literal, object, optional, safeParse, union, ValiError } from "valibot"

import { EMPTY, RE_WHITESPACE } from "./constants/shared.ts"
import { handleError } from "./utils/errors.ts"
import { BooleanSchema, TimeoutSchema, TitleSchema, UrlSchema } from "./utils/schemas.ts"

const EmptyOrUrlSchema = union([literal(""), UrlSchema])

const SECONDS_THIRTY_IN_MS = 30_000

const EnvSchema = object({
  API_TIMEOUT: optional(TimeoutSchema, SECONDS_THIRTY_IN_MS),
  TEST_FULL: optional(BooleanSchema, false),
  VITE_API_URL: optional(EmptyOrUrlSchema, EMPTY), // * NOTE: set in .env.local
  VITE_DEBUG: optional(BooleanSchema, false), // * NOTE: set in .env.local/.env.test
  VITE_TITLE: TitleSchema // * NOTE: set in .env
})

type OriginalEnv = InferOutput<typeof EnvSchema>

type MappedEnv = {
  [K in keyof OriginalEnv as K extends `VITE_${infer Rest}` ? Rest : K]: OriginalEnv[K]
}

type Title = [string, string]

type Env = Readonly<MappedEnv & { getTitle: () => Title }>

const result = safeParse(EnvSchema, import.meta.env)

if (!result.success) {
  handleError(new ValiError(result.issues))

  throw new Error("Could not parse environment variables")
}

const { VITE_API_URL, VITE_DEBUG, VITE_TITLE, ...original }: OriginalEnv = result.output

const env: Env = Object.freeze({
  ...original,
  API_URL: VITE_API_URL,
  DEBUG: VITE_DEBUG,
  TITLE: VITE_TITLE,
  getTitle(): Title {
    const [first = EMPTY, ...rest] = env.TITLE.trim().split(RE_WHITESPACE)

    return [first, rest.join(" ")]
  }
})

if (import.meta.main) {
  printVars(env).catch(handleError)
}

export { env }
