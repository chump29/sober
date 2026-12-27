import { type Nullable, type Nullish } from "@postfmly/types"

import { type Dayjs, default as dayjs } from "dayjs"
import { create } from "zustand"
import { shallow } from "zustand/shallow"

import { CostType } from "../constants/substances.ts"
import { type Cost } from "../types/metrics.ts"
import { defaultSubstance } from "../types/substances.ts"
import { calculateSavings, calculateStats } from "./calc.ts"
import { getKeyByValue, isDefined, round } from "./helpers.ts"
import { type Substance } from "./schemas.ts"
import { getStartDate } from "./substances.ts"

const getCost = (substance: Substance, date: string, now: Dayjs): Nullable<Cost> => {
  if (substance.cost <= 0) {
    return null
  }

  const savings = calculateSavings({
    date,
    cost: substance.cost,
    costType: substance.costType,
    now
  })

  return {
    cost: round(savings.today),
    costPer: round(substance.cost),
    costType: getKeyByValue(CostType, substance.costType)
  }
}

interface DisplayActions {
  getSelectedSubstance: () => Substance

  setDisplay: (date: Nullish<string>) => void
  setSelectedSubstance: (data: Substance) => void
}

interface DisplayStats {
  days: number
  fortnights: number
  hours: number
  minutes: number
  months: number
  seconds: number
  weeks: number
  years: number
}

interface Display extends DisplayStats {
  actions: DisplayActions
  cost: Nullable<Cost>
  selectedSubstance: Substance
}

const defaultValues: Readonly<DisplayStats> = {
  days: 0,
  fortnights: 0,
  hours: 0,
  minutes: 0,
  months: 0,
  seconds: 0,
  weeks: 0,
  years: 0
}

const displayStore = create<Display>()(
  (set, get): Display => ({
    actions: {
      getSelectedSubstance: (): Substance => get().selectedSubstance,
      setDisplay: (date: Nullish<string>): void => {
        const substance = get().selectedSubstance

        if (!isDefined(date)) {
          if (get().seconds !== 0 || get().minutes !== 0 || get().cost !== null) {
            set({
              ...defaultValues,
              cost: null
            })
          }

          return
        }

        const now = dayjs()

        // * NOTE: reducing updates
        const currentCost = get().cost
        const updatedCost = getCost(substance, date, now)

        set({
          ...calculateStats(date, substance.showDecimals, now),
          cost: shallow(currentCost, updatedCost) ? currentCost : updatedCost
        })
      },
      setSelectedSubstance: (data: Substance): void => {
        const startDate = getStartDate(data)

        if (!isDefined(startDate)) {
          set({
            ...defaultValues,
            cost: null,
            selectedSubstance: data
          })

          return
        }

        const now = dayjs()

        set({
          ...calculateStats(startDate, data.showDecimals, now),
          cost: getCost(data, startDate, now),
          selectedSubstance: data
        })
      }
    },
    ...defaultValues,
    cost: null,
    selectedSubstance: defaultSubstance
  })
)

// atomic
const useCost = (): Nullable<Cost> => displayStore((state: Display): Nullable<Cost> => state.cost)
const useDays = (): number => displayStore((state: Display): number => state.days)
const useFortnights = (): number => displayStore((state: Display): number => state.fortnights)
const useHours = (): number => displayStore((state: Display): number => state.hours)
const useMinutes = (): number => displayStore((state: Display): number => state.minutes)
const useMonths = (): number => displayStore((state: Display): number => state.months)
const useSeconds = (): number => displayStore((state: Display): number => state.seconds)
const useWeeks = (): number => displayStore((state: Display): number => state.weeks)
const useYears = (): number => displayStore((state: Display): number => state.years)
const useSelectedSubstance = (): Substance => displayStore((state: Display): Substance => state.selectedSubstance)

const useDisplayStoreActions = (): DisplayActions => displayStore((state: Display): DisplayActions => state.actions)

export {
  type DisplayActions,
  type DisplayStats,
  defaultValues,
  displayStore,
  useCost,
  useDays,
  useDisplayStoreActions,
  useFortnights,
  useHours,
  useMinutes,
  useMonths,
  useSeconds,
  useSelectedSubstance,
  useWeeks,
  useYears
}
