/**
 * Custom datetime format
 * @remarks YYYY-MM-DDTHH:mm:ss.SSSZ
 * @example 2026-08-22T04:20:45.720-05:00
 */
const DATETIME_FORMAT = "YYYY-MM-DDTHH:mm:ss.SSSZ"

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

/** One second, in milliseconds */
const ONE_SECOND_IN_MS = 1000

/**
 * Maximum string length
 * @default 64
 */
const MAX_LEN_STR = 64

/**
 * Minimum string length
 * @default 8
 */
const MIN_LEN_STR = 8

/**
 * Maximum email length
 * @default 254
 */
const MAX_LEN_EMAIL = 254

/** Percentage multiplier (0-100) */
const FACTOR = 100

/**
 * OTP length
 * @default 6
 */
const OTP_LEN = 6

/**
 * HTTP authentication scheme
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Authentication#authentication_schemes Authentication Schemes}
 */
const AUTH_SCHEME = "Bearer"

/** Matches one or more {@link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Regular_expressions/Character_class_escape#s whitespace} characters */
const RE_WHITESPACE = /\s+/v

/** Empty string */
const EMPTY = ""

export {
  AUTH_SCHEME,
  DATETIME_FORMAT,
  DATETIME_FORMAT_MILESTONE,
  DATETIME_FORMAT_OUTPUT,
  DATETIME_FORMAT_SHORT,
  DATETIME_FORMAT_SHORT_OUTPUT,
  DATETIME_MANTINE,
  EMPTY,
  FACTOR,
  MAX_LEN_EMAIL,
  MAX_LEN_STR,
  MIN_LEN_STR,
  ONE_SECOND_IN_MS,
  OTP_LEN,
  RE_WHITESPACE
}
