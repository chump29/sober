import { type Optional } from "@postfmly/types"

import { FACTOR } from "../constants/shared.ts"

/**
 * Get object values
 * @remarks Works on Record<string, string | number>
 * @param obj Object
 * @returns Array of object values
 */
const getObjectValues = <T extends string | number>(obj: Record<string, T>): T[] =>
  Object.values(obj).filter((value: unknown): value is T => typeof value === "string" || typeof value === "number")

/**
 * Get key by value
 * @param obj Const literal
 * @param value Value
 * @returns Key or empty string
 */
const getKeyByValue = <T extends Record<string, number>>(obj: T, value: number): string =>
  Object.keys(obj).find((key: string): boolean => obj[key] === value) ?? ""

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

/**
 * Format currency in USD
 * @example currencyFormatter.format(num)
 */
const currencyFormatter = new Intl.NumberFormat("en-US", { currency: "USD", style: "currency" })

/**
 * Get random element from array
 * @param arr Array
 * @returns Random element, or undefined if empty
 * @see {@link https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues getRandomValues()}
 */
const getRandomElement = <T>(arr: Readonly<T[]>): Optional<T> => {
  if (arr.length === 0) {
    return
  }

  const [randomValue = 0] = crypto.getRandomValues(new Uint32Array(1))
  return arr[randomValue % arr.length]
}

/** Determine if object is defined */
const isDefined = <T>(obj: T): obj is NonNullable<T> => {
  if (obj === null || obj === undefined) {
    return false
  }

  if (typeof obj === "string" || Array.isArray(obj)) {
    return obj.length > 0
  }

  if (typeof obj === "object") {
    return Object.keys(obj).length > 0
  }

  return true
}

/** Get UUID without hyphens */
const getRandomSeed = (): string => crypto.randomUUID().replaceAll("-", "")

/** Clamp to non-negative value */
const nonNegative = (n: number): number => Math.max(0, n)

/**
 * Pluralize word
 * @param word Non-pluralized word
 * @remarks Adds "s" if count is != 1
 * @param count Number to evaluate
 * @returns `count` and word
 * @example const cats = ["mine"]; pluralize("Cat", cats.length) // 1 Cat
 * @example const cats = ["mine", "yours"]; pluralize("Cat", cats.length) // 2 Cats
 */
const pluralize = (word: string, count: number): string => {
  const newWord = count === 1 ? word : `${word}s`

  return `${count.toLocaleString()} ${newWord}`
}

const RE_WHITESPACE = /\s+/v

/**
 * Convert value to title case
 * @remarks Capitalizes first letter of each word
 * @param value String
 * @returns `value` in title case
 */
const titleCase = (value: string): string =>
  value
    .trim()
    .toLowerCase()
    .split(RE_WHITESPACE)
    .map((word: string): string => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")

/**
 * Narrows object or throws error
 * @param obj Object
 * @param msg Optional message to throw
 * @returns Narrowed object
 * @throws Error If `obj` is nullish
 */
const narrowOrThrow = <T>(obj: T, msg = "Invalid object"): NonNullable<T> => {
  if (obj === null || obj === undefined) {
    throw new Error(msg)
  }

  return obj
}

export {
  currencyFormatter,
  getKeyByValue,
  getObjectValues,
  getRandomElement,
  getRandomSeed,
  isDefined,
  narrowOrThrow,
  nonNegative,
  pluralize,
  round,
  roundDown,
  titleCase
}
