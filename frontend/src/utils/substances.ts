import { type Dayjs, default as dayjs } from "dayjs"

import { nonNegative } from "./helpers.ts"
import { type Streak, type Substance } from "./schemas.ts"

const getActiveStreak = (substance: Substance): Streak =>
  substance.streaks.find((s: Streak): boolean => !s.endDate) ?? substance.streaks[0]

/**
 * Get substance active streak start date
 * @param substance Substance
 * @returns Start date
 */
const getStartDate = (substance: Substance): string => getActiveStreak(substance).startDate

/**
 * Get longest substance non-active streak
 * @param substance Substance
 * @param now Dayjs object
 * @returns Longest streak
 */
const getLongestStreak = (substance: Substance, now: Dayjs = dayjs()): Streak => {
  const getDuration = (streak: Streak): number => nonNegative(dayjs(streak.endDate ?? now).diff(streak.startDate))

  return substance.streaks.reduce(
    (longest: Streak, current: Streak): Streak => (getDuration(current) > getDuration(longest) ? current : longest)
  )
}

export { getLongestStreak, getStartDate }
