// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { render, screen } from "@testing-library/react"
import { default as dayjs } from "dayjs"

import { MilestoneType } from "../../../src/constants/metrics.ts"
import { DATETIME_FORMAT_MILESTONE, DATETIME_FORMAT_SHORT, FACTOR } from "../../../src/constants/shared.ts"
import { Milestones } from "../../../src/pages/Milestones.tsx"
import { type SharedProps } from "../../../src/types/shared.ts"
import { TIME } from "../../../src/utils/calc.ts"
import { getObjectValues } from "../../../src/utils/helpers.ts"
import { type Substance } from "../../../src/utils/schemas.ts"
import { getStartDate } from "../../../src/utils/substances.ts"
import { getSubstanceStartingAt, toDisplay } from "../utils/helpers.ts"

const Substances = (): JSX.Element => <div data-testid="substances" />
mock.module(
  "../../../src/components/Substances.tsx",
  (): Record<string, unknown> => ({
    Substances
  })
)

const TOTAL_MILESTONES: number = getObjectValues(MilestoneType).length
const PARTIAL_COMPLETED_COUNT = 4
const MIN_FULL_YEARS = 6
const MAX_FULL_YEARS = 15

let substance: Substance
let setSelectedSubstance: ReturnType<typeof mock>
let currentUser: Nullable<string>

const renderMilestones = (overrides: Partial<SharedProps> = {}): void => {
  const props = {
    allSubstances: [substance],
    selectedSubstance: substance,
    setSelectedSubstance,
    substances: [toDisplay(substance)],
    user: currentUser,
    ...overrides
  }

  render(<Milestones {...props} />, { wrapper: MantineProvider })
}

beforeEach((): void => {
  const randomDays = fake.number.int({
    max: Math.floor(TIME.DAYS_3MO) - 1,
    min: Math.ceil(TIME.DAYS_PER_MONTH) + 1
  })

  substance = getSubstanceStartingAt(dayjs().subtract(randomDays, "days"))
  currentUser = fake.internet.jwt()
  setSelectedSubstance = mock((): undefined => undefined)
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Milestones", (): void => {
  test("displays substances and header", (): void => {
    renderMilestones()

    expect(screen.getByTestId("substances")).toBeInTheDocument()
    expect(screen.getByText("YOUR JOURNEY")).toBeInTheDocument()
    expect(screen.getByText("Every milestone is worth celebrating")).toBeInTheDocument()

    const startDate = getStartDate(substance)

    expect(screen.getByText(`Started on ${dayjs(startDate).format(DATETIME_FORMAT_SHORT)}`)).toBeInTheDocument()
  })

  test("displays milestones", (): void => {
    renderMilestones()

    for (const m of getObjectValues(MilestoneType)) {
      expect(screen.getByText(m)).toBeInTheDocument()
    }
  })

  test("displays no MilestoneItems", (): void => {
    const startDate = dayjs().subtract(fake.number.int({ max: TIME.HOURS_PER_DAY - 1, min: 1 }), "hours")

    renderMilestones({
      selectedSubstance: getSubstanceStartingAt(startDate)
    })

    expect(screen.queryByText("0%")).toBeNull()
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0")
    expect(screen.getAllByText("Upcoming")).toHaveLength(TOTAL_MILESTONES)
    expect(screen.queryByText("Completed")).toBeNull()
    expect(screen.getByText(`Target: ${startDate.add(1, "day").format(DATETIME_FORMAT_MILESTONE)}`)).toBeInTheDocument()
  })

  test("displays partial milestones", (): void => {
    // * NOTE: between 1 month + 1 day and 1 quarter - 1 day: 1 Day, 1 Week, 1 Fortnight, 1 Month (4 of 9)
    const startDate = dayjs(getStartDate(substance))

    const expectedPercent = Math.trunc((PARTIAL_COMPLETED_COUNT / TOTAL_MILESTONES) * FACTOR)

    renderMilestones({
      selectedSubstance: getSubstanceStartingAt(startDate)
    })

    expect(screen.getByText(`${expectedPercent}%`)).toBeInTheDocument()
    expect(screen.getAllByText("Completed")).toHaveLength(PARTIAL_COMPLETED_COUNT)
    expect(screen.getAllByText("Upcoming")).toHaveLength(TOTAL_MILESTONES - PARTIAL_COMPLETED_COUNT)
    expect(
      screen.getByText(`Reached: ${startDate.add(1, "day").format(DATETIME_FORMAT_MILESTONE)}`)
    ).toBeInTheDocument()
    expect(
      screen.getByText(`Reached: ${startDate.add(TIME.DAYS_PER_FORTNIGHT, "days").format(DATETIME_FORMAT_MILESTONE)}`)
    ).toBeInTheDocument()
  })

  test("displays completed milestones", (): void => {
    const yearsAgo = dayjs().subtract(fake.number.int({ max: MAX_FULL_YEARS, min: MIN_FULL_YEARS }), "years")

    renderMilestones({
      selectedSubstance: getSubstanceStartingAt(yearsAgo)
    })

    expect(screen.getByText("100%")).toBeInTheDocument()
    expect(screen.getAllByText("Completed")).toHaveLength(TOTAL_MILESTONES)
    expect(screen.queryByText("Upcoming")).toBeNull()
  })

  test("clamps date", (): void => {
    // * NOTE: 1/31/26 + 1 month should be 2/28/26 (not 30 days, 3/3/26)
    const jan31 = dayjs("2026-01-31T12:00:00.000") // local

    renderMilestones({
      selectedSubstance: getSubstanceStartingAt(jan31)
    })

    expect(screen.getByText("Reached: Feb 28, 2026")).toBeInTheDocument()
  })
})
