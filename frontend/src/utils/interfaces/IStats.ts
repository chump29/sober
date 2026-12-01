import { type TablerIcon } from "@tabler/icons-react"

import { type StatsType } from "../schemas.ts"

type HealthStats<T extends StatsType, K extends string> = Record<K | "overall", number> & { type: T }

// * NOTE: leaving I prefix even though types
export type IAlcohol = HealthStats<typeof StatsType.Alcohol, "bloodPressure" | "longTerm" | "sleep">
export type ICannabis = HealthStats<typeof StatsType.Cannabis, "focus" | "sleep" | "thc">
export type IOpioids = HealthStats<typeof StatsType.Opioids, "mood" | "physical" | "sleep">
export type ISedatives = HealthStats<typeof StatsType.Sedatives, "anxiety" | "sleep" | "withdrawal">
export type ISmoking = HealthStats<typeof StatsType.Smoking, "longTerm" | "lungFunction" | "oxygenation">
export type IStimulants = HealthStats<typeof StatsType.Stimulants, "cardiovascular" | "dopamine" | "sleep">
export type IHealth = IAlcohol | ICannabis | IOpioids | ISedatives | ISmoking | IStimulants

export interface IStat {
  bg: string
  color: string
  description: string
  icon: TablerIcon
  isMoney?: boolean
  label: string
  tooltip?: string
  value?: number | IHealth
}

export interface IChart {
  days: number
  label: string
  savings: number
}
