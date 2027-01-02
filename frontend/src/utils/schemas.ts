import { type Nullable } from "@postfmly/types"

import { validateStrict } from "compare-versions"
import { default as dayjs } from "dayjs"
import {
  type CheckIssue,
  check,
  digits,
  email,
  enum_,
  fallback,
  type GenericSchema,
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
  parseBoolean,
  pipe,
  regex,
  safeParse,
  strictObject,
  string,
  toNumber,
  transform,
  trim,
  tuple,
  tupleWithRest,
  union,
  unknown,
  url,
  words
} from "valibot"

import { Endpoint, HttpMethod, RE_PLACEHOLDER } from "../constants/endpoints.ts"
import { StatsType } from "../constants/metrics.ts"
import { AUTH_SCHEME, MAX_LEN_EMAIL, MAX_LEN_STR, MIN_LEN_STR, ONE_SECOND_IN_MS, OTP_LEN } from "../constants/shared.ts"
import { CostType } from "../constants/substances.ts"
import { AvatarType } from "../constants/ui.ts"
import { type ApiEndpoint } from "../types/endpoints.ts"
import { handleError } from "./errors.ts"
import { getObjectValues } from "./helpers.ts"

/**
 * Validate string
 * @remarks Non-empty string
 */
const StringSchema = pipe(string(), trim(), nonEmpty())

/**
 * Validate boolean
 * @remarks Valid boolean {@link https://valibot.dev/api/parseBoolean/ value}
 * @returns Boolean conversion, or false
 */
const BooleanSchema = fallback(pipe(unknown(), parseBoolean()), false)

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

const StringToNumberSchema = pipe(StringSchema, toNumber())

const TWO_MINUTES_IN_MS = 120_000

/**
 * Validate API timeout
 * @remarks Integer, min value = {@link ONE_SECOND_IN_MS}, max value = {@link TWO_MINUTES_IN_MS}
 */
const TimeoutSchema = pipe(
  union([number(), StringToNumberSchema]),
  integer(),
  minValue(ONE_SECOND_IN_MS),
  maxValue(TWO_MINUTES_IN_MS)
)

type TimeoutSchema = typeof TimeoutSchema

/**
 * Validate cost
 * @remarks number, >= 0
 */
const CostSchema = pipe(number(), minValue(0))

/**
 * Validate substance name
 * @remarks Non-empty string, max length = {@link MAX_LEN_STR}
 */
const NameSchema = pipe(
  string(),
  nonEmpty("Name cannot be empty"),
  check((s: string): boolean => s === s.trim(), "Name cannot start or end with spaces"),
  maxLength(MAX_LEN_STR, `Name must be less than ${MAX_LEN_STR + 1} characters`)
)

/**
 * Validate password
 * @remarks Non-empty string, min length = {@link MIN_LEN_STR}, max length = {@link MAX_LEN_STR}
 */
const PassSchema = pipe(
  string(),
  nonEmpty("Password cannot be empty"),
  check((s: string): boolean => s === s.trim(), "Password cannot start or end with spaces"),
  minLength(MIN_LEN_STR, `Password must be at least ${MIN_LEN_STR} characters`),
  maxLength(MAX_LEN_STR, `Password must be less than ${MAX_LEN_STR + 1} characters`)
)

/**
 * Validate email
 * @remarks Non-empty string, max length = {@link MAX_LEN_EMAIL}, valid email address
 * @see {@link https://github.com/open-circle/valibot/blob/main/library/src/regex.ts#L47 EMAIL_REGEX}
 */
const EmailSchema = pipe(
  string(),
  nonEmpty("Email cannot be empty"),
  check((s: string): boolean => s === s.trim(), "Email cannot start or end with spaces"),
  maxLength(MAX_LEN_EMAIL, `Email must be less than ${MAX_LEN_EMAIL + 1} characters`),
  email("Invalid email")
)

/**
 * Validate ID
 * @remarks Optional<number>, > 0
 * @default undefined
 * @returns Integer
 */
const IdSchema = optional(pipe(number(), integer(), gtValue(0)))

/**
 * Validate HTTP method
 * @remarks Valid HTTP method
 */
const MethodSchema = enum_(HttpMethod)

/** Validate {@link CostType} */
const CostTypeSchema = enum_(CostType)

type CostTypeSchema = typeof CostTypeSchema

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

/**Validate {@link StatsType} */
const StatsTypeSchema = enum_(StatsType)

type StatsTypeSchema = typeof StatsTypeSchema

/** Validate an OTP */
const OTPSchema = pipe(
  string(),
  nonEmpty("OTP cannot be empty"),
  check((s: string): boolean => s === s.trim(), "OTP cannot start or end with spaces"),
  length(OTP_LEN, `Code must be ${OTP_LEN} digits`),
  digits("OTP must be numeric")
)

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
 * @remarks Null, undefined, or non-empty string + length = {@link UUID_LEN} + {@link UUID_REGEX UUIDv4 (no hyphens)}
 */
const AvatarSeedSchema = nullish(pipe(StringSchema, length(UUID_LEN), regex(UUID_REGEX)))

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
  token_type: optional(literal(AUTH_SCHEME))
})

/** Validate {@link Quote} */
const QuoteSchema = tuple([StringSchema, StringSchema])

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
  id: IdSchema,
  method: MethodSchema,
  token: optional(StringSchema)
})

type FetchClientSettings = InferOutput<typeof FetchClientSettingsSchema>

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
 * Validate URL
 * @remark Non-empty string, valid {@link https://developer.mozilla.org/en-US/docs/Web/API/URL/URL URL}
 */
const UrlSchema = pipe(StringSchema, url())

/** Validate title */
const TitleSchema = pipe(StringSchema, words("en-US", 2))

/** Validate {@link Equivalent} */
const EquivalentSchema = strictObject({
  comment: optional(StringSchema),
  cost: pipe(number(), gtValue(0)),
  includeFraction: BooleanSchema,
  name: StringSchema,
  plural: optional(StringSchema),
  verb: optional(StringSchema)
})

type Equivalent = InferOutput<typeof EquivalentSchema>

/**
 * Schema validator
 * @remark Use when validate() would log invalid keystrokes to console
 */
const fieldValidator =
  <S extends GenericSchema>(schema: S) =>
  (value: unknown): Nullable<string> => {
    const result = safeParse(schema, value)

    return result.success ? null : (result.issues[0]?.message ?? "Invalid value")
  }

/** Validate a {@link https://semver.org/ semver} */
const VersionSchema = pipe(
  StringSchema,
  check((s: string): boolean => validateStrict(s))
)

export {
  AvatarTypeSchema,
  BooleanSchema,
  CostTypeSchema,
  DateTimeSchema,
  EmailSchema,
  EndpointSchema,
  type Equivalent,
  EquivalentSchema,
  type FetchClientSettings,
  FetchClientSettingsSchema,
  type Forgot,
  fieldValidator,
  JWTSchema,
  type Login,
  NameSchema,
  OTPSchema,
  PassSchema,
  type Quote,
  QuoteSchema,
  type Register,
  type Reset,
  StatsTypeSchema,
  type Streak,
  StringSchema,
  type Substance,
  SubstanceSchema,
  TimeoutSchema,
  TitleSchema,
  type UpdateStreak,
  UpdateStreakSchema,
  type UpdateUser,
  UrlSchema,
  type User,
  UserSchema,
  VersionSchema,
  validate
}
