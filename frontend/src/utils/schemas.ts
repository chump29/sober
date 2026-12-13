// cSpell: ignore sssz

import { parse as ms } from "@lukeed/ms"
import { default as dayjs } from "dayjs"
import {
  boolean,
  type CheckIssue,
  check,
  digits,
  email,
  enum_,
  gtValue,
  guard,
  type InferOutput,
  integer,
  isoTimestamp,
  length,
  literal,
  maxLength,
  maxValue,
  minLength,
  minValue,
  nonEmpty,
  nullish,
  number,
  optional,
  parse,
  pipe,
  regex,
  strictObject,
  string,
  transform,
  trim
} from "valibot"

import { Endpoint, HttpMethod } from "./index.ts"

/**
 * Validate string
 * @summary Non-empty string
 */
const StringSchema = pipe(string(), trim(), nonEmpty())

type StringSchema = typeof StringSchema

/**
 * Validate boolean
 * @summary Valid boolean {@link https://developer.mozilla.org/en-US/docs/Glossary/Truthy value}
 */
const BooleanSchema = boolean()

type BooleanSchema = typeof BooleanSchema

/**
 * Custom datetime format
 * @summary YYYY-MM-DDTHH:mm:ss.SSSZ
 * @example 2026-08-22T04:20:45.720-05:00
 */
const DATETIME_FORMAT = "YYYY-MM-DDTHH:mm:ss.SSSZ"

/**
 * Validate datetime
 * @summary Non-empty string, valid {@link https://www.iso.org/iso-8601-date-and-time-format.html ISO 8601} datetime format
 * @returns UTC datetime
 */
const DateTimeSchema = pipe(
  StringSchema,
  isoTimestamp("Not a valid ISO 8601 datetime format"),
  check(
    (s: string): boolean => dayjs(s).isValid(),
    (e: CheckIssue<string>): string => `Invalid date: ${e.input}`
  ),
  transform((d: string): string => dayjs(d).utc().format())
)

type DateTimeSchema = typeof DateTimeSchema

/**
 * Datetime short output format
 * @summary dddd, MMMM Do, YYYY
 * @example Saturday, August 22nd, 2026
 */
const DATETIME_FORMAT_SHORT_OUTPUT = "dddd, MMMM Do, YYYY"

/**
 * Datetime output format
 * @summary dddd, MMMM Do, YYYY @ h:mm A
 * @example Saturday, August 22nd, 2026 @ 4:20 AM
 */
const DATETIME_FORMAT_OUTPUT = `${DATETIME_FORMAT_SHORT_OUTPUT} @ h:mm A`

/**
 * Datetime short format
 * @summary MM/DD/YY
 * @example 09/22/26
 */
const DATETIME_FORMAT_SHORT = "MM/DD/YY"

/**
 * Datetime milestone format
 * @summary MMM D, YYYY
 * @example Aug 22, 2026
 */
const DATETIME_FORMAT_MILESTONE = "MMM D, YYYY"

/**
 * Datetime returned from Mantine DateTimePicker
 * @summary YYYY-MM-DD HH:mm:ss
 * @example 2026-09-22 04:20:00
 */
const DATETIME_MANTINE = "YYYY-MM-DD HH:mm:ss"

const MIN_TIMEOUT = ms("1s")
const MAX_TIMEOUT = ms("2m")

/**
 * Validate API timeout
 * @summary Integer, min value = {@link MIN_TIMEOUT}, max value = {@link MAX_TIMEOUT}, in ms
 */
const TimeoutSchema = pipe(number(), integer(), minValue(MIN_TIMEOUT), maxValue(MAX_TIMEOUT))

type TimeoutSchema = typeof TimeoutSchema

/**
 * Validate cost
 * @summary number, >= 0
 */
const CostSchema = pipe(number(), minValue(0))

type CostSchema = typeof CostSchema

/**
 * Maximum string length
 * @default 64
 */
const MAX_LEN_STR = 64

/**
 * Validate substance name
 * @summary Non-empty string, max length = {@link MAX_LEN_STR}
 */
const NameSchema = pipe(StringSchema, maxLength(MAX_LEN_STR))

type NameSchema = typeof NameSchema

/**
 * Minimum string length
 * @default 8
 */
const MIN_LEN_STR = 8

/**
 * Validate password
 * @summary Non-empty string, min length = {@link MIN_LEN_STR}, max length = {@link MAX_LEN_STR}
 */
const PassSchema = pipe(StringSchema, minLength(MIN_LEN_STR), maxLength(MAX_LEN_STR))

type PassSchema = typeof PassSchema

/**
 * Maximum email length
 * @default 254
 */
const MAX_LEN_EMAIL = 254

/**
 * Validate email
 * @summary Non-empty string, max length = {@link MAX_LEN_EMAIL}, valid email address
 * @see {@link https://github.com/open-circle/valibot/blob/main/library/src/regex.ts#L47 EMAIL_REGEX}
 */
const EmailSchema = pipe(StringSchema, maxLength(MAX_LEN_EMAIL), email())

type EmailSchema = typeof EmailSchema

/**
 * Validate ID
 * @summary Optional<number>, > 0
 * @default undefined
 * @returns Integer
 */
const IdSchema = optional(pipe(number(), integer(), gtValue(0)))

type IdSchema = typeof IdSchema

/**
 * Validate HTTP method
 * @summary Valid HTTP method
 */
const MethodSchema = enum_(HttpMethod)

type MethodSchema = typeof MethodSchema

/** Cost type */
const CostType = {
  Day: 0,
  Month: 2,
  Week: 1,
  Year: 3
} as const

type CostType = (typeof CostType)[keyof typeof CostType]

/** Validate {@link CostType} */
const CostTypeSchema = enum_(CostType)

type CostTypeSchema = typeof CostTypeSchema

type DynamicEndpoint<
  TPath extends string,
  TValue extends string
> = TPath extends `${infer Prefix}{${string}}${infer Suffix}` ? `${Prefix}${TValue}${Suffix}` : TPath
type ApiEndpoint = DynamicEndpoint<(typeof Endpoint)[keyof typeof Endpoint], string>
const RE_PLACEHOLDER = /\{[^}]+\}/u
const staticEndpoints = new Set<string>(
  Object.values(Endpoint).filter((path: string): boolean => !RE_PLACEHOLDER.test(path))
)
const dynamicRegexes = Object.values(Endpoint)
  .filter((path: string): boolean => RE_PLACEHOLDER.test(path))
  .map((path: string): RegExp => {
    const pattern = path
      .split(RE_PLACEHOLDER)
      .map((part: string): string => RegExp.escape(part))
      .join("\\d+")
    return new RegExp(`^${pattern}$`, "v")
  })
const isApiEndpoint = (val: string): val is ApiEndpoint =>
  staticEndpoints.has(val) || dynamicRegexes.some((re: RegExp): boolean => re.test(val))

/** Validate {@link Endpoint} */
const EndpointSchema = pipe(StringSchema, guard(isApiEndpoint))

type EndpointSchema = typeof EndpointSchema

/** Resolves dynamic endpoint */
const resolveEndpoint = (endpoint: (typeof Endpoint)[keyof typeof Endpoint], id: number): ApiEndpoint =>
  parse(EndpointSchema, endpoint.replace(RE_PLACEHOLDER, String(id)))

/** Stats type */
const StatsType = {
  Alcohol: 1,
  Cannabis: 2,
  None: 0,
  Opioids: 3,
  Sedatives: 4,
  Smoking: 5,
  Stimulants: 6
} as const

type StatsType = (typeof StatsType)[keyof typeof StatsType]

/**Validate {@link StatsType} */
const StatsTypeSchema = enum_(StatsType)

type StatsTypeSchema = typeof StatsTypeSchema

/**
 * OTP length
 * @default 6
 */
const OTP_LEN = 6

/** Validate an OTP */
const OTPSchema = pipe(StringSchema, length(OTP_LEN), digits())

/** Validate a Login object */
const LoginSchema = strictObject({
  email: EmailSchema,
  password: PassSchema
})

// * NOTE: leaving I prefix even though type
type ILogin = InferOutput<typeof LoginSchema>

/** Validate an {@link IRegister} object */
const RegisterSchema = strictObject({
  email: EmailSchema,
  name: NameSchema,
  password: PassSchema
})

// * NOTE: leaving I prefix even though type
type IRegister = InferOutput<typeof RegisterSchema>

/** Validate a Forgot object */
const ForgotSchema = strictObject({
  email: EmailSchema
})

// * NOTE: leaving I prefix even though type
type IForgot = InferOutput<typeof ForgotSchema>

/** Validate a Reset object */
const ResetSchema = strictObject({
  code: OTPSchema,
  email: EmailSchema,
  password: PassSchema
})

// * NOTE: leaving I prefix even though type
type IReset = InferOutput<typeof ResetSchema>

/**
 * UUIDv4 length
 * @summary Without dashes
 */
const UUID_LEN = 32

/**
 * UUIDv4 regex
 * @summary Without dashes
 * @see {@link https://www.rfc-editor.org/info/rfc9562/#section-5.4 UUID Version 4}
 */
const UUID_REGEX = /^[\da-f]{12}4[\da-f]{3}[89ab][\da-f]{15}$/iv

/**
 * Validate avatar seed
 * @summary Non-empty string, length = {@link UUID_LEN}
 */
const AvatarSeedSchema = nullish(pipe(StringSchema, length(UUID_LEN), regex(UUID_REGEX)))

/** Avatar type */
const AvatarType = {
  Glass: 0,
  Landscape: 1,
  Waves: 2
} as const

type AvatarType = (typeof AvatarType)[keyof typeof AvatarType]

/**Validate {@link AvatarType} */
const AvatarTypeSchema = optional(enum_(AvatarType))

type AvatarTypeSchema = typeof AvatarTypeSchema

/** Validate an {@link IUser} object */
const UserSchema = strictObject({
  avatarSeed: AvatarSeedSchema,
  avatarType: AvatarTypeSchema,
  email: EmailSchema,
  name: NameSchema,
  seen: DateTimeSchema,
  user: StringSchema
})

// * NOTE: leaving I prefix even though type
type IUser = InferOutput<typeof UserSchema>

/** Validate a JWT object */
const JWTSchema = strictObject({
  access_token: StringSchema,
  token_type: optional(literal("Bearer"))
})

/** Validate an {@link IQuote} object */
const QuoteSchema = strictObject({
  author: StringSchema,
  quote: StringSchema
})

// * NOTE: leaving I prefix even though type
type IQuote = InferOutput<typeof QuoteSchema>

/**
 * Validate user update
 */
const UpdateUserSchema = strictObject({
  avatarSeed: AvatarSeedSchema,
  avatarType: AvatarTypeSchema
})

// * NOTE: leaving I prefix even though type
type IUpdateUser = InferOutput<typeof UpdateUserSchema>

/**
 * Validate streak update
 */
const UpdateStreakSchema = strictObject({
  id: IdSchema,
  startDate: DateTimeSchema
})

// * NOTE: leaving I prefix even though type
type IUpdateStreak = InferOutput<typeof UpdateStreakSchema>

export {
  AvatarType,
  AvatarTypeSchema,
  BooleanSchema,
  CostSchema,
  CostType,
  CostTypeSchema,
  DATETIME_FORMAT,
  DATETIME_FORMAT_MILESTONE,
  DATETIME_FORMAT_OUTPUT,
  DATETIME_FORMAT_SHORT,
  DATETIME_FORMAT_SHORT_OUTPUT,
  DATETIME_MANTINE,
  DateTimeSchema,
  EmailSchema,
  EndpointSchema,
  ForgotSchema,
  IdSchema,
  type IForgot,
  type ILogin,
  type IQuote,
  type IRegister,
  type IReset,
  type IUpdateStreak,
  type IUpdateUser,
  type IUser,
  JWTSchema,
  LoginSchema,
  MAX_LEN_EMAIL,
  MAX_LEN_STR,
  MethodSchema,
  MIN_LEN_STR,
  NameSchema,
  OTP_LEN,
  OTPSchema,
  PassSchema,
  QuoteSchema,
  RegisterSchema,
  ResetSchema,
  resolveEndpoint,
  StatsType,
  StatsTypeSchema,
  StringSchema,
  TimeoutSchema,
  UpdateStreakSchema,
  UpdateUserSchema,
  UserSchema
}
