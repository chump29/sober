import { error } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { match, P } from "ts-pattern"
import { type GenericSchema, type InferOutput, isValiError, parse, summarize } from "valibot"

/**
 * Show {@link https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API Fetch API} error message
 * @param response {@link https://developer.mozilla.org/en-US/docs/Web/API/Response Response} object
 * @param options {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Error/Error#options ErrorOptions} object
 */
class FetchError extends Error {
  constructor(response: Response, options?: ErrorOptions) {
    super(`❌ Error: ${response.status} - ${response.statusText}`, options)

    this.name = "FetchError"

    Object.setPrototypeOf(this, FetchError.prototype)
  }
}

/**
 * Show custom error message
 * @param e The error object
 */
const handleError = (e: unknown): void => {
  match<unknown, void>(e)
    .with(P.intersection(P.instanceOf(DOMException), { name: "TimeoutError" }), () => error("Request timed out"))
    .with(P.when(isValiError), (v) => error(summarize(v.issues)))
    .otherwise(() => error(e))
}

/**
 * Validate object
 * @param o Object
 * @param s Validation schema
 * @returns Validated object
 * @example validate(["1", "2"], StringArrayToNumberSchema) // returns [1, 2]
 * @example validate("12", StringToNumberSchema) // returns 12
 */
const validate = <S extends GenericSchema>(o: unknown, s: S): Nullable<InferOutput<S>> => {
  if (o === undefined || o === null) {
    return null
  }

  try {
    return parse(s, o)
  } catch (e: unknown) {
    handleError(e)

    return null
  }
}

/**
 * Get key by value
 * @param obj Const literal
 * @param value Value
 * @returns Key or empty string
 */
const getKeyByValue = <T extends Record<string, number>>(obj: T, value: number): string =>
  Object.keys(obj).find((key: string): boolean => obj[key] === value) ?? ""

/** {@link https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods HTTP request methods} */
const HttpMethod = {
  DELETE: "DELETE",
  GET: "GET",
  HEAD: "HEAD",
  PATCH: "PATCH",
  POST: "POST",
  PUT: "PUT"
} as const

/** Percentage multiplier (0-100) */
const FACTOR = 100

/**
 * Rounds number to two decimal places
 * @param num Number
 * @returns Rounded number
 */
const round = (num: number): number => Math.round((num + Math.sign(num) * Number.EPSILON) * FACTOR) / FACTOR

/**
 * Rounds number down to nearest whole number
 * @param num Number
 * @returns Rounded down number
 */
const roundDown = (num: number): number => Math.floor(num)

const Page = {
  Home: "home",
  Milestones: "milestones",
  Settings: "settings",
  Stats: "stats"
} as const

type Page = (typeof Page)[keyof typeof Page]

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

type Endpoint = (typeof Endpoint)[keyof typeof Endpoint]

/** Maximum number of substances allowed */
const MAX_SUBSTANCES = 5

/** Metrics */
const Metric = {
  Days: "days",
  Fortnights: "fortnights",
  Hours: "hours",
  Minutes: "minutes",
  Months: "months",
  Seconds: "seconds",
  Weeks: "weeks",
  Years: "years"
} as const

/** Milestones */
const Milestone = {
  Day: "1 Day",
  Fortnight: "1 Fortnight",
  Month: "1 Month",
  Months3: "3 Months",
  Months6: "6 Months",
  Week: "1 Week",
  Year: "1 Year",
  Years2: "2 Years",
  Years5: "5 Years"
} as const

/** Per X */
const Per = {
  Day: "Per Day",
  Fortnight: "Per Fortnight",
  Hour: "Per Hour",
  Minute: "Per Minute",
  Month: "Per Month",
  Second: "Per Second",
  Week: "Per Week",
  Year: "Per Year"
} as const

/**
 * Format currency in USD
 * @example currencyFormatter.format(num)
 */
const currencyFormatter = new Intl.NumberFormat("en-US", { currency: "USD", style: "currency" })

/** Login modal mode */
const Mode = {
  Forgot: "forgot",
  Login: "login",
  Register: "register",
  Reset: "reset"
} as const

type Mode = (typeof Mode)[keyof typeof Mode]

/**
 * Get random element from array
 * @param arr Array
 * @returns Random element, or undefined if empty
 */
const getRandomElement = <T>(arr: readonly T[]): Optional<T> => {
  if (arr.length === 0) {
    return
  }

  return arr[Math.floor(Math.random() * arr.length)]
}

/** One second, in milliseconds */
const ONE_SECOND_IN_MS = 1000

/**
 * Get object values
 * @summary Works on Record<string, string | number>
 * @param obj Object
 * @returns Array of object values
 */
const getObjectValues = <T extends string | number>(obj: Record<string, T>): T[] =>
  Object.values(obj).filter((value: unknown): value is T => typeof value === "string" || typeof value === "number")

/** Determine if object is defined */
const isDefined = <T>(obj: T): obj is NonNullable<T> => {
  if (obj === null || obj === undefined) {
    return false
  }

  if (typeof obj === "string" || Array.isArray(obj)) {
    return obj.length > 0
  }

  if (obj instanceof Map || obj instanceof Set) {
    return obj.size > 0
  }

  if (typeof obj === "object") {
    return Object.keys(obj).length > 0
  }

  return true // primitives
}

export {
  currencyFormatter,
  Endpoint,
  FACTOR,
  FetchError,
  getKeyByValue,
  getObjectValues,
  getRandomElement,
  HttpMethod,
  handleError,
  isDefined,
  MAX_SUBSTANCES,
  Metric,
  Milestone,
  Mode,
  ONE_SECOND_IN_MS,
  Page,
  Per,
  round,
  roundDown,
  validate
}
