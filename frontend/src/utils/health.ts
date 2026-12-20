// cSpell: ignore mehta,niaaa,nida,samhsa,neuroadaptation,neurochemical,hyperexcitability,gaba

import { type Optional, type Prettify } from "@postfmly/types"

import { default as pluralize } from "@jarrodek/pluralize"
import { match } from "ts-pattern"

import { StatsType } from "../constants/metrics.ts"
import { FACTOR } from "../constants/shared.ts"
import { type Chart, type Savings } from "../types/metrics.ts"
import { TIME } from "./calc.ts"
import { round } from "./helpers.ts"

/*
 * Recovery percentages are modeled using standard exponential saturation curves (1 − e⁻ᵏᵗ)
 * calibrated to clinical abstinence milestones from The Lancet (Wood et al., 2018), BMJ Open (Mehta et al., 2018),
 * NIAAA/PMC organ recovery reviews, CDC/American Cancer Society smoking cessation timelines, and NIDA/SAMHSA
 * withdrawal and neuroadaptation recovery guidelines.
 */

const K = {
  [StatsType.Alcohol]: {
    BP: 0.012,
    LONG_TERM: 0.0015,
    OVERALL: 0.0055,
    SLEEP: 0.1
  },
  [StatsType.Cannabis]: {
    FOCUS: 0.0248,
    OVERALL: 0.0333,
    SLEEP: 0.0495,
    THC: 0.0693
  },
  [StatsType.Opioids]: {
    MOOD: 0.0077,
    OVERALL: 0.0111,
    PHYSICAL: 0.1386,
    SLEEP: 0.033
  },
  [StatsType.Sedatives]: {
    ANXIETY: 0.0058,
    OVERALL: 0.0082,
    SLEEP: 0.0154,
    WITHDRAWAL: 0.0495
  },
  [StatsType.Smoking]: {
    LONG_TERM: 0.0019,
    LUNGS: 0.0111,
    OVERALL: 0.0052,
    OXYGENATION: 0.214
  },
  [StatsType.Stimulants]: {
    CARDIOVASCULAR: 0.231,
    DOPAMINE: 0.0058,
    OVERALL: 0.0082,
    SLEEP: 0.0495
  }
} as const

const recovery = (k: number, days: number): number => round(FACTOR * (1 - Math.exp(-k * days)))

type HealthStats<T extends StatsType, K extends string> = Prettify<Record<K | "overall", number> & { type: T }>
type Alcohol = HealthStats<typeof StatsType.Alcohol, "bloodPressure" | "longTerm" | "sleep">
type Cannabis = HealthStats<typeof StatsType.Cannabis, "focus" | "sleep" | "thc">
type Opioids = HealthStats<typeof StatsType.Opioids, "mood" | "physical" | "sleep">
type Sedatives = HealthStats<typeof StatsType.Sedatives, "anxiety" | "sleep" | "withdrawal">
type Smoking = HealthStats<typeof StatsType.Smoking, "longTerm" | "lungFunction" | "oxygenation">
type Stimulants = HealthStats<typeof StatsType.Stimulants, "cardiovascular" | "dopamine" | "sleep">
type Health = Alcohol | Cannabis | Opioids | Sedatives | Smoking | Stimulants

const health = (type: StatsType, days: number): Optional<Health> => {
  if (days === 0) {
    return undefined
  }

  return match<StatsType, Optional<Health>>(type)
    .with(StatsType.None, () => undefined)
    .with(StatsType.Alcohol, (): Alcohol => {
      const rates = K[StatsType.Alcohol]

      return {
        bloodPressure: recovery(rates.BP, days),
        longTerm: recovery(rates.LONG_TERM, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Alcohol
      }
    })
    .with(StatsType.Cannabis, (): Cannabis => {
      const rates = K[StatsType.Cannabis]

      return {
        focus: recovery(rates.FOCUS, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        thc: recovery(rates.THC, days),
        type: StatsType.Cannabis
      }
    })
    .with(StatsType.Opioids, (): Opioids => {
      const rates = K[StatsType.Opioids]

      return {
        mood: recovery(rates.MOOD, days),
        overall: recovery(rates.OVERALL, days),
        physical: recovery(rates.PHYSICAL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Opioids
      }
    })
    .with(StatsType.Sedatives, (): Sedatives => {
      const rates = K[StatsType.Sedatives]

      return {
        anxiety: recovery(rates.ANXIETY, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Sedatives,
        withdrawal: recovery(rates.WITHDRAWAL, days)
      }
    })
    .with(StatsType.Smoking, (): Smoking => {
      const rates = K[StatsType.Smoking]

      return {
        longTerm: recovery(rates.LONG_TERM, days),
        lungFunction: recovery(rates.LUNGS, days),
        overall: recovery(rates.OVERALL, days),
        oxygenation: recovery(rates.OXYGENATION, days),
        type: StatsType.Smoking
      }
    })
    .with(StatsType.Stimulants, (): Stimulants => {
      const rates = K[StatsType.Stimulants]

      return {
        cardiovascular: recovery(rates.CARDIOVASCULAR, days),
        dopamine: recovery(rates.DOPAMINE, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Stimulants
      }
    })
    .exhaustive()
}

// * NOTE: not being exact
const DAYS_IN_MONTH = 30
const DAYS_IN_TWO_MONTHS = 60
const DAYS_IN_QUARTER = 90
const DAYS_IN_HALF_YEAR = 180
const DAYS_IN_YEAR = 365

const buildSavingsChart = (savings: Savings, days: number, isMobile: boolean): Chart[] => {
  const intDays = Math.trunc(days)

  const milestones: Chart[] = [
    { days: 1, label: "1 Day", savings: savings.day },
    { days: TIME.DAYS_PER_WEEK, label: "1 Week", savings: savings.week },
    { days: DAYS_IN_MONTH, label: "30 Days", savings: savings.month },
    { days: DAYS_IN_TWO_MONTHS, label: "60 Days", savings: savings.months2 },
    { days: DAYS_IN_QUARTER, label: "90 Days", savings: savings.months3 },
    { days: DAYS_IN_HALF_YEAR, label: "6 Months", savings: savings.months6 },
    { days: DAYS_IN_YEAR, label: "1 Year", savings: savings.year }
  ].filter((milestone: Chart): boolean => milestone.days !== intDays)

  return [
    ...milestones,
    { days, label: isMobile ? "Today" : `Today (${pluralize("Day", intDays, true)})`, savings: savings.today },
    { days: intDays + TIME.DAYS_PER_YEAR, label: isMobile ? "+1 Year" : "1 Year From Now", savings: savings.next }
  ].sort((a: Chart, b: Chart): number => a.days - b.days)
}

export { buildSavingsChart, type Health, health }
