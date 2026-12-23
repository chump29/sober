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
 */
const getRandomElement = <T>(arr: Readonly<T[]>): Optional<T> => {
  if (arr.length === 0) {
    return
  }

  return arr[Math.floor(Math.random() * arr.length)]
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

export {
  currencyFormatter,
  getKeyByValue,
  getObjectValues,
  getRandomElement,
  getRandomSeed,
  isDefined,
  nonNegative,
  round,
  roundDown
}
