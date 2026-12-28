import { colord, extend } from "colord"
import { default as oklch } from "colord/plugins/oklch"

import { getRandomElement, isDefined, narrowOrThrow } from "./helpers.ts"

extend([oklch])

// * NOTE: from theme.css
const ACCENT_COLORS = [
  "--accent-blue",
  "--accent-cyan",
  "--accent-green",
  "--accent-lime",
  "--accent-orange",
  "--accent-pink",
  "--accent-purple",
  "--accent-red"
] as const

const FALLBACK_COLOR = "oklch(62.33% 0.2056 256.33deg)" // --accent-blue

type AccentVar = (typeof ACCENT_COLORS)[number]

const resolveHex = (cssVar: AccentVar): string => {
  const value = getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim()

  return colord(isDefined(value) ? value : FALLBACK_COLOR).toHex()
}

/** Get all theme colors (as hex) */
const getAllColors = (): string[] => ACCENT_COLORS.map(resolveHex)

/** Get random theme color (as hex) */
const getRandomColor = (): string => resolveHex(narrowOrThrow(getRandomElement(ACCENT_COLORS)))

export { getAllColors, getRandomColor }
