import { beforeEach, describe, expect, test } from "bun:test"

import { type Nullable } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { renderHook } from "@testing-library/react"
import { default as dayjs } from "dayjs"

import { DATETIME_FORMAT } from "../../../src/constants/shared.ts"
import { CostType } from "../../../src/constants/substances.ts"
import { type Cost } from "../../../src/types/metrics.ts"
import { defaultSubstance } from "../../../src/types/substances.ts"
import { TIME } from "../../../src/utils/calc.ts"
import {
  type DisplayActions,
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
} from "../../../src/utils/displayStore.ts"
import { type Substance } from "../../../src/utils/schemas.ts"
import { getSubstanceStartingAt } from "./helpers.ts"

interface SubstanceResult {
  cost: number
  days: number
  substance: Substance
}

interface AtomicHooksResult {
  actions: DisplayActions
  cost: Nullable<Cost>
  days: number
  fortnights: number
  hours: number
  minutes: number
  months: number
  seconds: number
  selectedSubstance: Substance
  weeks: number
  years: number
}

const getDays = (): number => fake.number.int({ max: TIME.DAYS_PER_MONTH, min: 1 })

const createSubstance = (days: number = getDays(), cost: number = Number(fake.commerce.price())): SubstanceResult => ({
  cost,
  days,
  substance: getSubstanceStartingAt(dayjs().subtract(days, "days"), { cost, costType: CostType.Day })
})

beforeEach((): void => {
  displayStore.setState(displayStore.getInitialState(), true)
})

describe("displayStore", (): void => {
  test("verify defaults", (): void => {
    const state = displayStore.getState()

    expect(state).toMatchObject(defaultValues)
    expect(state.cost).toBeNull()
    expect(state.selectedSubstance).toStrictEqual(defaultSubstance)
  })

  test("setSelectedSubstance, cost > 0", (): void => {
    const { cost, days, substance } = createSubstance()

    const { setSelectedSubstance, getSelectedSubstance } = displayStore.getState().actions

    setSelectedSubstance(substance)

    const state = displayStore.getState()

    expect(getSelectedSubstance()).toStrictEqual(substance)
    expect(state.days).toBe(days)
    expect(state.cost?.costPer).toBe(cost)
  })

  test("setSelectedSubstance, cost = 0", (): void => {
    const days = getDays()

    const { substance } = createSubstance(days, 0)

    displayStore.getState().actions.setSelectedSubstance(substance)

    expect(displayStore.getState().cost).toBeNull()
    expect(displayStore.getState().days).toBe(days)
  })

  test("setSelectedSubstance, empty date resets metrics and cost", (): void => {
    const { days, substance } = createSubstance()

    const { setSelectedSubstance } = displayStore.getState().actions

    setSelectedSubstance(substance)

    expect(displayStore.getState().days).toBe(days)
    expect(displayStore.getState().cost).not.toBeNull()

    const emptySubstance = getSubstanceStartingAt("")

    setSelectedSubstance(emptySubstance)

    expect(displayStore.getState().selectedSubstance).toStrictEqual(emptySubstance)
    expect(displayStore.getState()).toMatchObject(defaultValues)
    expect(displayStore.getState().cost).toBeNull()
  })

  test("setDisplay - date = null resets state and is a no-op when already reset", (): void => {
    const { substance } = createSubstance()

    const { setDisplay, setSelectedSubstance } = displayStore.getState().actions

    setDisplay(null)

    expect(displayStore.getState()).toMatchObject(defaultValues)

    setSelectedSubstance(substance)

    setDisplay(null)

    expect(displayStore.getState()).toMatchObject(defaultValues)
    expect(displayStore.getState().cost).toBeNull()
  })

  test("setDisplay - update preserves unchanged cost reference and updates when date changes", (): void => {
    const { days, substance } = createSubstance()

    const { setDisplay, setSelectedSubstance } = displayStore.getState().actions

    let date = dayjs().subtract(days, "days").format(DATETIME_FORMAT)

    setSelectedSubstance(substance)

    setDisplay(date)

    const initialCost = displayStore.getState().cost

    expect(displayStore.getState().days).toBe(days)
    expect(initialCost).not.toBeNull()

    setDisplay(date)

    expect(displayStore.getState().cost).toBe(initialCost)

    date = dayjs(date).subtract(1, "day").format(DATETIME_FORMAT)

    setDisplay(date)

    expect(displayStore.getState().days).toBe(days + 1)
    expect(displayStore.getState().cost).not.toBeNull()
  })

  test("atomics return values", (): void => {
    const { substance } = createSubstance()

    displayStore.getState().actions.setSelectedSubstance(substance)

    const { result } = renderHook(
      (): AtomicHooksResult => ({
        actions: useDisplayStoreActions(),
        cost: useCost(),
        days: useDays(),
        fortnights: useFortnights(),
        hours: useHours(),
        minutes: useMinutes(),
        months: useMonths(),
        seconds: useSeconds(),
        selectedSubstance: useSelectedSubstance(),
        weeks: useWeeks(),
        years: useYears()
      })
    )

    const state = displayStore.getState()

    expect(result.current).toStrictEqual({
      actions: state.actions,
      cost: state.cost,
      days: state.days,
      fortnights: state.fortnights,
      hours: state.hours,
      minutes: state.minutes,
      months: state.months,
      seconds: state.seconds,
      selectedSubstance: substance,
      weeks: state.weeks,
      years: state.years
    })
  })
})
