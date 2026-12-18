// cSpell: ignore sssz

import { type ValueOf } from "@postfmly/types"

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
  trim,
  tupleWithRest,
  union
} from "valibot"

/**
 * Validate string
 * @remarks Non-empty string
 */
const StringSchema = pipe(string(), trim(), nonEmpty())

type StringSchema = typeof StringSchema

/**
 * Validate boolean
 * @remarks Valid boolean {@link https://developer.mozilla.org/en-US/docs/Glossary/Truthy value}
 */
const BooleanSchema = boolean()

type BooleanSchema = typeof BooleanSchema

/**
 * Custom datetime format
 * @remarks YYYY-MM-DDTHH:mm:ss.SSSZ
 * @example 2026-08-22T04:20:45.720-05:00
 */
const DATETIME_FORMAT = "YYYY-MM-DDTHH:mm:ss.SSSZ"

/**
 * Validate datetime
 * @remarks Non-empty string, valid {@link https://www.iso.org/iso-8601-date-and-time-format.html ISO 8601} datetime format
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
 * @remarks dddd, MMMM Do, YYYY
 * @example Saturday, August 22nd, 2026
 */
const DATETIME_FORMAT_SHORT_OUTPUT = "dddd, MMMM Do, YYYY"

/**
 * Datetime output format
 * @remarks dddd, MMMM Do, YYYY @ h:mm A
 * @example Saturday, August 22nd, 2026 @ 4:20 AM
 */
const DATETIME_FORMAT_OUTPUT = `${DATETIME_FORMAT_SHORT_OUTPUT} @ h:mm A`

/**
 * Datetime short format
 * @remarks MM/DD/YY
 * @example 09/22/26
 */
const DATETIME_FORMAT_SHORT = "MM/DD/YY"

/**
 * Datetime milestone format
 * @remarks MMM D, YYYY
 * @example Aug 22, 2026
 */
const DATETIME_FORMAT_MILESTONE = "MMM D, YYYY"

/**
 * Datetime returned from Mantine DateTimePicker
 * @remarks YYYY-MM-DD HH:mm:ss
 * @example 2026-09-22 04:20:00
 */
const DATETIME_MANTINE = "YYYY-MM-DD HH:mm:ss"

const MAX_TIMEOUT = ms("2m")

/** One second, in milliseconds */
const ONE_SECOND_IN_MS = 1000

/**
 * Validate API timeout
 * @remarks Integer, min value = {@link ONE_SECOND_IN_MS}, max value = {@link MAX_TIMEOUT}, in ms
 */
const TimeoutSchema = pipe(number(), integer(), minValue(ONE_SECOND_IN_MS), maxValue(MAX_TIMEOUT))

type TimeoutSchema = typeof TimeoutSchema

/**
 * Validate cost
 * @remarks number, >= 0
 */
const CostSchema = pipe(number(), minValue(0))

/**
 * Maximum string length
 * @default 64
 */
const MAX_LEN_STR = 64

/**
 * Validate substance name
 * @remarks Non-empty string, max length = {@link MAX_LEN_STR}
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
 * @remarks Non-empty string, min length = {@link MIN_LEN_STR}, max length = {@link MAX_LEN_STR}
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
 * @remarks Non-empty string, max length = {@link MAX_LEN_EMAIL}, valid email address
 * @see {@link https://github.com/open-circle/valibot/blob/main/library/src/regex.ts#L47 EMAIL_REGEX}
 */
const EmailSchema = pipe(StringSchema, maxLength(MAX_LEN_EMAIL), email())

type EmailSchema = typeof EmailSchema

/**
 * Validate ID
 * @remarks Optional<number>, > 0
 * @default undefined
 * @returns Integer
 */
const IdSchema = optional(pipe(number(), integer(), gtValue(0)))

/** {@link https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Methods HTTP request methods} */
const HttpMethod = {
  DELETE: "DELETE",
  GET: "GET",
  HEAD: "HEAD",
  PATCH: "PATCH",
  POST: "POST",
  PUT: "PUT"
} as const

/**
 * Validate HTTP method
 * @remarks Valid HTTP method
 */
const MethodSchema = enum_(HttpMethod)

/** Cost type */
const CostType = {
  Day: 0,
  Month: 2,
  Week: 1,
  Year: 3
} as const

type CostType = ValueOf<typeof CostType>

/** Validate {@link CostType} */
const CostTypeSchema = enum_(CostType)

type CostTypeSchema = typeof CostTypeSchema

/**
 * Get object values
 * @remarks Works on Record<string, string | number>
 * @param obj Object
 * @returns Array of object values
 */
const getObjectValues = <T extends string | number>(obj: Record<string, T>): T[] =>
  Object.values(obj).filter((value: unknown): value is T => typeof value === "string" || typeof value === "number")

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

type DynamicEndpoint<
  TPath extends string,
  TValue extends string = `${number}`
> = TPath extends `${infer Prefix}{${string}}${infer Suffix}` ? `${Prefix}${TValue}${Suffix}` : TPath
type ApiEndpoint = DynamicEndpoint<Endpoint>
const RE_PLACEHOLDER = /\{[^}]+\}/u
const staticEndpoints = new Set<string>()
const dynamicRegexes: RegExp[] = []
for (const path of getObjectValues(Endpoint)) {
  if (RE_PLACEHOLDER.test(path)) {
    const pattern = path
      .split(RE_PLACEHOLDER)
      .map((part: string): string => RegExp.escape(part))
      .join("\\d+")
    dynamicRegexes.push(new RegExp(`^${pattern}$`, "v"))
  } else {
    staticEndpoints.add(path)
  }
}
const isApiEndpoint = (val: string): val is ApiEndpoint =>
  staticEndpoints.has(val) || dynamicRegexes.some((re: RegExp): boolean => re.test(val))

/** Validate {@link Endpoint} */
const EndpointSchema = pipe(StringSchema, guard(isApiEndpoint))

type DynamicEndpointRoute = Extract<Endpoint, `${string}{${string}}${string}`>

/** Resolve dynamic endpoint */
const resolveEndpoint = (endpoint: DynamicEndpointRoute, id: number): ApiEndpoint =>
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

type StatsType = ValueOf<typeof StatsType>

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

/** Validate {@link Login} */
const LoginSchema = strictObject({
  email: EmailSchema,
  password: PassSchema
})

type Login = InferOutput<typeof LoginSchema>

/** Validate {@link Register} */
const RegisterSchema = strictObject({
  email: EmailSchema,
  name: NameSchema,
  password: PassSchema
})

type Register = InferOutput<typeof RegisterSchema>

/** Validate {@link Forgot} */
const ForgotSchema = strictObject({
  email: EmailSchema
})

type Forgot = InferOutput<typeof ForgotSchema>

/** Validate a {@link Reset} object */
const ResetSchema = strictObject({
  code: OTPSchema,
  email: EmailSchema,
  password: PassSchema
})

type Reset = InferOutput<typeof ResetSchema>

/**
 * UUIDv4 length
 * @remarks Without dashes
 */
const UUID_LEN = 32

/**
 * UUIDv4 regex
 * @remarks Without dashes
 * @see {@link https://www.rfc-editor.org/info/rfc9562/#section-5.4 UUID Version 4}
 */
const UUID_REGEX = /^[\da-f]{12}4[\da-f]{3}[89ab][\da-f]{15}$/iv

/**
 * Validate avatar seed
 * @remarks Non-empty string, length = {@link UUID_LEN}
 */
const AvatarSeedSchema = nullish(pipe(StringSchema, length(UUID_LEN), regex(UUID_REGEX)))

/** Avatar type */
const AvatarType = {
  Glass: 0,
  Landscape: 1,
  Waves: 2
} as const

type AvatarType = ValueOf<typeof AvatarType>

/**Validate {@link AvatarType} */
const AvatarTypeSchema = optional(enum_(AvatarType))

/** Validate {@link User} */
const UserSchema = strictObject({
  avatarSeed: AvatarSeedSchema,
  avatarType: AvatarTypeSchema,
  email: EmailSchema,
  name: NameSchema,
  seen: DateTimeSchema,
  user: StringSchema
})

type User = InferOutput<typeof UserSchema>

/** Validate a JWT object */
const JWTSchema = strictObject({
  access_token: StringSchema,
  token_type: optional(literal("Bearer"))
})

/** Validate {@link Quote} */
const QuoteSchema = strictObject({
  author: StringSchema,
  quote: StringSchema
})

type Quote = InferOutput<typeof QuoteSchema>

/** Validate {@link UpdateUser} */
const UpdateUserSchema = strictObject({
  avatarSeed: AvatarSeedSchema,
  avatarType: AvatarTypeSchema
})

type UpdateUser = InferOutput<typeof UpdateUserSchema>

/** Validate {@link UpdateStreak} */
const UpdateStreakSchema = strictObject({
  id: IdSchema,
  startDate: DateTimeSchema
})

type UpdateStreak = InferOutput<typeof UpdateStreakSchema>

/** Validate {@link Streak} */
const StreakSchema = strictObject({
  endDate: nullish(DateTimeSchema), // API=null, UI=undefined
  startDate: DateTimeSchema
})

type Streak = InferOutput<typeof StreakSchema>

/** Validate {@link Substance} */
const SubstanceSchema = strictObject({
  cost: CostSchema,
  costType: CostTypeSchema,
  id: IdSchema,
  name: NameSchema,
  showCoin: BooleanSchema,
  showCost: BooleanSchema,
  showDecimals: BooleanSchema,
  showTime: BooleanSchema,
  statsType: StatsTypeSchema,
  streaks: tupleWithRest([StreakSchema], StreakSchema)
})

type Substance = InferOutput<typeof SubstanceSchema>

/** Validate {@link FetchClientSettings} */
const FetchClientSettingsSchema = strictObject({
  body: optional(
    union([
      ForgotSchema,
      LoginSchema,
      RegisterSchema,
      ResetSchema,
      SubstanceSchema,
      UpdateUserSchema,
      UpdateStreakSchema
    ])
  ),
  endpoint: EndpointSchema,
  id: optional(IdSchema),
  method: MethodSchema,
  token: optional(StringSchema)
})

type FetchClientSettings = InferOutput<typeof FetchClientSettingsSchema>

export {
  AvatarType,
  AvatarTypeSchema,
  BooleanSchema,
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
  Endpoint,
  type FetchClientSettings,
  FetchClientSettingsSchema,
  type Forgot,
  getObjectValues,
  HttpMethod,
  JWTSchema,
  type Login,
  MAX_LEN_EMAIL,
  MAX_LEN_STR,
  MIN_LEN_STR,
  NameSchema,
  ONE_SECOND_IN_MS,
  OTP_LEN,
  OTPSchema,
  PassSchema,
  type Quote,
  QuoteSchema,
  type Register,
  type Reset,
  resolveEndpoint,
  StatsType,
  StatsTypeSchema,
  type Streak,
  StringSchema,
  type Substance,
  SubstanceSchema,
  TimeoutSchema,
  type UpdateStreak,
  UpdateStreakSchema,
  type UpdateUser,
  type User,
  UserSchema
}
