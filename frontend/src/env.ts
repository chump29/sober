import { printVars } from "@postfmly/logger"

import { parse as ms } from "@lukeed/ms"
import { bool, cleanEnv, makeExactValidator, str, url } from "envalid"
import { parse } from "valibot"

import { handleError } from "./utils/index.ts"
import { TimeoutSchema } from "./utils/schemas.ts"

const timeoutValidator = makeExactValidator((s: string): number => parse(TimeoutSchema, Number(s)))

const originalEnv = cleanEnv(import.meta.env, {
  API_TIMEOUT: timeoutValidator({ default: ms("30s") }),
  TEST_FULL: bool({ default: false }),
  VITE_API_URL: url({ default: "" }), // * NOTE: set in .env.local
  VITE_DEBUG: bool({ default: false, testDefault: true }), // * NOTE: set in .env.local
  VITE_TITLE: str({ default: "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ" }) // * NOTE: used in HTML
})

type OriginalEnv = typeof originalEnv

type Env = Omit<OriginalEnv, "VITE_API_URL" | "VITE_DEBUG" | "VITE_TITLE"> & {
  readonly API_URL: string
  readonly DEBUG: boolean
  readonly TITLE: string
}

const { VITE_API_URL, VITE_DEBUG, VITE_TITLE, ...original }: OriginalEnv = originalEnv

const env: Env = Object.freeze({
  ...original,
  API_URL: VITE_API_URL,
  DEBUG: VITE_DEBUG,
  TITLE: VITE_TITLE
})

if (import.meta.main) {
  printVars(env).catch(handleError)
}

export { env }
