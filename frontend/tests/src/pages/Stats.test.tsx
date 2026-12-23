// cSpell: ignore gaba

// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Nullable, type Optional } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { render, screen } from "@testing-library/react"
import { userEvent } from "@testing-library/user-event"
import { default as dayjs } from "dayjs"

import { Per, StatsType } from "../../../src/constants/metrics.ts"
import { DATETIME_FORMAT, DATETIME_FORMAT_SHORT } from "../../../src/constants/shared.ts"
import { CostType } from "../../../src/constants/substances.ts"
import { Stats } from "../../../src/pages/Stats.tsx"
import { type Chart, type Savings } from "../../../src/types/metrics.ts"
import { type SharedProps } from "../../../src/types/shared.ts"
import { TIME } from "../../../src/utils/calc.ts"
import { type DisplayStats, defaultValues } from "../../../src/utils/displayStore.ts"
import { currencyFormatter, getObjectValues } from "../../../src/utils/helpers.ts"
import { type Substance } from "../../../src/utils/schemas.ts"
import { getStartDate } from "../../../src/utils/substances.ts"
import { getSubstance, getSubstanceStartingAt, toDisplay } from "../utils/helpers.ts"

type MockComponent = Record<string, unknown>

const Substances = (): JSX.Element => <div data-testid="substances" />
mock.module(
  "../../../src/components/Substances.tsx",
  (): MockComponent => ({
    Substances
  })
)

interface LineChartMockProps {
  data: Chart[]
  valueFormatter?: (value: number) => string
  xAxisProps?: {
    height?: number
    interval?: number
    tick?: {
      angle?: number
      textAnchor?: string
    }
  }
  yAxisProps?: {
    tickFormatter?: (value: number) => string
  }
}
const lineChartMock = mock((_: LineChartMockProps): null => null)
const LineChart = (props: LineChartMockProps): JSX.Element => {
  lineChartMock(props)

  return <div data-testid="line-chart" />
}
const getLastChartProps = (): Optional<LineChartMockProps> => lineChartMock.mock.calls.at(-1)?.[0]
mock.module(
  "@mantine/charts",
  (): MockComponent => ({
    LineChart
  })
)

let isMobile = false
mock.module(
  "@mantine/hooks",
  async (): Promise<MockComponent> => ({
    ...(await import("@mantine/hooks")),
    useMediaQuery: (): boolean => isMobile
  })
)

const HEALTH_BAR_COUNT = 4
const MIN_ALCOHOL_DAYS = 75
const MIN_SMOKING_DAYS = 65
const MIN_BAR_DAYS = 200
const THIRTY_DAYS = 30
const ANGLE = -45
const DECIMALS_8 = 8
const DECIMALS_6 = 6

const getNum = (): number => fake.number.int({ max: 100, min: 10 })

const getDecimal = (hasDecimals: boolean): number =>
  fake.number.float({ fractionDigits: hasDecimals ? 2 : 0, max: 100, min: 10 })

// * NOTE: arbitrary
const getStats = (hasDecimals: boolean): DisplayStats => ({
  days: getNum(),
  fortnights: getNum(),
  hours: getNum(),
  minutes: getNum(),
  months: getDecimal(hasDecimals),
  seconds: getNum(),
  weeks: getDecimal(hasDecimals),
  years: getDecimal(hasDecimals)
})

let statsMock: DisplayStats = defaultValues

const getAmount = (): number => Number(fake.finance.amount({ max: 100, min: 5 }))

// * NOTE: arbitrary
const getSavings = (): Savings => ({
  day: getAmount(),
  month: getAmount(),
  months2: getAmount(),
  months3: getAmount(),
  months6: getAmount(),
  next: getAmount(),
  today: getAmount(),
  week: getAmount(),
  year: getAmount()
})

let savingsMock: Savings = getSavings()

mock.module(
  "../../../src/utils/calc.ts",
  (): MockComponent => ({
    TIME,
    calculateSavings: (): Savings => savingsMock,
    calculateStats: (): DisplayStats => statsMock
  })
)

let substance: Substance

let setSelectedSubstance: ReturnType<typeof mock>

let currentUser: Nullable<string>

const renderStats = (overrides: Partial<SharedProps> = {}): void => {
  const props = {
    allSubstances: [substance],
    selectedSubstance: substance,
    setSelectedSubstance,
    substances: [toDisplay(substance)],
    user: currentUser,
    ...overrides
  }

  render(<Stats {...props} />, { wrapper: MantineProvider })
}

const RE_PERCENT = /%/v

beforeEach((): void => {
  isMobile = false

  const startDays = fake.number.int({ max: Math.floor(TIME.DAYS_PER_YEAR), min: 1 })

  substance = getSubstanceStartingAt(dayjs().subtract(startDays, "days"), {
    cost: getAmount(),
    costType: CostType.Day,
    showCoin: true,
    showCost: true,
    showDecimals: fake.datatype.boolean(),
    showTime: true,
    statsType: StatsType.Alcohol
  })

  statsMock = getStats(substance.showDecimals)

  savingsMock = getSavings()

  currentUser = fake.internet.jwt()

  setSelectedSubstance = mock((): undefined => undefined)
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Stats", (): void => {
  test("displays stat cards", (): void => {
    renderStats()

    expect(screen.getByTestId("substances")).toBeInTheDocument()
    expect(screen.getByText("DAYS SOBER")).toBeInTheDocument()
    expect(screen.getByText("MONEY SAVED")).toBeInTheDocument()
    expect(screen.getByText("POTENTIAL HEALTH GAIN")).toBeInTheDocument()

    const startDate = getStartDate(substance)

    expect(screen.getByText(`Since ${dayjs(startDate).format(DATETIME_FORMAT_SHORT)}`)).toBeInTheDocument()
    expect(screen.getByText(`Based on $${savingsMock.day.toFixed(2)} per Day`)).toBeInTheDocument()
  })

  test("hides savings when showCost is false", (): void => {
    renderStats({ selectedSubstance: getSubstance({ showCost: false }) })

    expect(screen.queryByText("MONEY SAVED")).toBeNull()
    expect(screen.queryByText("SAVINGS BREAKDOWN")).toBeNull()
    expect(screen.queryByTestId("line-chart")).toBeNull()
  })

  test("hides savings when cost is 0", (): void => {
    renderStats({ selectedSubstance: getSubstance({ cost: 0, showCost: true }) })

    expect(screen.getByText("MONEY SAVED")).toBeInTheDocument()
    expect(screen.queryByText("SAVINGS BREAKDOWN")).toBeNull()
    expect(screen.queryByTestId("line-chart")).toBeNull()
  })

  test("displays recovery begins today when days = 0", (): void => {
    statsMock = {
      ...statsMock,
      days: 0
    }
    savingsMock = {
      ...savingsMock,
      today: 0
    }

    renderStats()

    expect(screen.getByText("Your recovery begins today…")).toBeInTheDocument()
    expect(
      screen.queryByText(
        "Illustrative population-level estimates, not measured individual recovery or a clinical prediction."
      )
    ).toBeNull()
  })

  test("displays alcohol bars", (): void => {
    // * NOTE: >= 75 days ensures all four bars are > 10%
    statsMock = {
      ...statsMock,
      days: fake.number.int({ max: Math.floor(TIME.DAYS_PER_YEAR), min: MIN_ALCOHOL_DAYS })
    }

    renderStats()

    expect(screen.getByText("Sleep & Metabolic Gain")).toBeInTheDocument()
    expect(screen.getByText("Organ & Blood Pressure Gain")).toBeInTheDocument()
    expect(screen.getByText("Long Term Risk Reduction")).toBeInTheDocument()
    expect(screen.getByText("Overall Physiological Recovery")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Illustrative population-level estimates, not measured individual recovery or a clinical prediction."
      )
    ).toBeInTheDocument()

    expect(screen.getAllByText(RE_PERCENT)).toHaveLength(HEALTH_BAR_COUNT)
  })

  test("hides bars", (): void => {
    statsMock = {
      ...statsMock,
      days: 1
    }

    renderStats()

    expect(screen.queryByText(RE_PERCENT)).toBeNull()
  })

  test("displays savings breakdown", (): void => {
    const MIN_AMOUNT = 15
    const amount = fake.number.int({ max: 100, min: MIN_AMOUNT })

    savingsMock = {
      ...savingsMock,
      day: amount
    }

    renderStats()

    expect(screen.getByText("SAVINGS BREAKDOWN")).toBeInTheDocument()
    expect(screen.getByText("Estimated savings based on your selected frequency and amount")).toBeInTheDocument()

    for (const label of getObjectValues(Per)) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }

    expect(screen.getByText(`$${(amount / TIME.SECONDS_PER_DAY).toFixed(DECIMALS_8)}`)).toBeInTheDocument()
    expect(screen.getByText(`$${(amount / TIME.MINUTES_PER_DAY).toFixed(DECIMALS_6)}`)).toBeInTheDocument()
    expect(screen.getByText(`$${amount.toFixed(2)}`)).toBeInTheDocument()
  })

  test("displays chart", (): void => {
    // * NOTE: the "30 Days" milestone is replaced by "Today (30 Days)"
    statsMock = {
      ...statsMock,
      days: THIRTY_DAYS
    }

    renderStats()

    expect(screen.getByTestId("line-chart")).toBeInTheDocument()

    const chartProps = getLastChartProps()

    expect(chartProps).toBeDefined()
    if (chartProps === undefined) {
      throw new Error("Expected chartProps to be defined")
    }

    expect(chartProps.data.some((d: Chart): boolean => d.label === "30 Days")).toBe(false)
    expect(chartProps.data.some((d: Chart): boolean => d.label === "Today (30 Days)")).toBe(true)
    expect(chartProps.data.some((d: Chart): boolean => d.label === "1 Year From Now")).toBe(true)

    const daysOrder = chartProps.data.map((d: Chart): number => d.days)

    expect(daysOrder).toStrictEqual([...daysOrder].sort((a: number, b: number): number => a - b))

    const thousand = fake.number.int({ max: 2000, min: 1000 })

    const hundred = fake.number.int({ max: 200, min: 100 })

    expect(chartProps.valueFormatter?.(thousand)).toBe(currencyFormatter.format(thousand))
    expect(chartProps.yAxisProps?.tickFormatter?.(0)).toHaveLength(0)
    expect(chartProps.yAxisProps?.tickFormatter?.(hundred)).toBe(currencyFormatter.format(hundred))
    expect(chartProps.xAxisProps?.interval).toBe(0)
    expect(chartProps.xAxisProps?.tick?.angle).toBe(ANGLE)
  })

  test("show chart - mobile", (): void => {
    isMobile = true

    renderStats()

    const chartProps = getLastChartProps()

    expect(chartProps?.data.some((d: Chart): boolean => d.label === "Today")).toBe(true)
    expect(chartProps?.data.some((d: Chart): boolean => d.label === "+1 Year")).toBe(true)
    expect(chartProps?.xAxisProps?.interval).toBe(1)
    expect(chartProps?.xAxisProps?.tick?.angle).toBe(0)
  })

  test("displays smoking bars", (): void => {
    // * NOTE: >= 65 days ensures all four bars are > 10%
    statsMock = {
      ...statsMock,
      days: fake.number.int({ max: Math.floor(TIME.DAYS_PER_YEAR), min: MIN_SMOKING_DAYS })
    }

    renderStats({ selectedSubstance: getSubstance({ statsType: StatsType.Smoking }) })

    expect(screen.getByText("Oxygenation & Circulation")).toBeInTheDocument()
    expect(screen.getByText("Lung & Cilia Function")).toBeInTheDocument()
    expect(screen.getByText("Heart & Vascular Risk Reduction")).toBeInTheDocument()
    expect(screen.getByText("Overall Respiratory Recovery")).toBeInTheDocument()

    expect(screen.getAllByText(RE_PERCENT)).toHaveLength(HEALTH_BAR_COUNT)
  })

  test("hides health card when StatsType.None", (): void => {
    renderStats({ selectedSubstance: getSubstance({ statsType: StatsType.None }) })

    expect(screen.queryByText("POTENTIAL HEALTH GAIN")).toBeNull()
    expect(screen.queryByText("Your recovery begins today…")).toBeNull()
  })

  test("verifies decimals", (): void => {
    const num = fake.number.float({ max: 0.0099 })

    savingsMock = {
      ...savingsMock,
      day: num
    }

    renderStats()

    expect(screen.getByText(`Based on $${num.toFixed(DECIMALS_8)} per Day`)).toBeInTheDocument()
  })

  test.each([
    {
      bars: ["THC Clearance", "Sleep Architecture", "Cognitive Focus", "Overall Recovery"],
      statsType: StatsType.Cannabis
    },
    {
      bars: ["Physical Stabilization", "Sleep Regulation", "Mood & Endorphins", "Overall Recovery"],
      statsType: StatsType.Opioids
    },
    {
      bars: ["Withdrawal Stabilization", "Sleep Restoration", "Anxiety & GABA Balance", "Overall Recovery"],
      statsType: StatsType.Sedatives
    },
    {
      bars: ["Cardiovascular Relief", "Sleep & Energy", "Dopamine Recovery", "Overall Recovery"],
      statsType: StatsType.Stimulants
    }
  ])("displays $statsType bars", ({ bars, statsType }): void => {
    statsMock = {
      ...statsMock,
      days: fake.number.int({ max: Math.floor(TIME.DAYS_PER_YEAR), min: MIN_BAR_DAYS })
    }

    renderStats({ selectedSubstance: getSubstance({ statsType }) })

    for (const bar of bars) {
      expect(screen.getByText(bar)).toBeInTheDocument()
    }

    expect(screen.getAllByText(RE_PERCENT)).toHaveLength(HEALTH_BAR_COUNT)
  })

  test("displays longest streak tooltip from completed streak", async (): Promise<void> => {
    const longestDays = fake.number.int({ max: 90, min: 20 })
    const activeDays = fake.number.int({ max: 15, min: 1 })
    const completedEndDays = activeDays + fake.number.int({ max: 10, min: 2 })
    const completedStartDays = completedEndDays + longestDays

    const completedStart = dayjs().subtract(completedStartDays, "days").format(DATETIME_FORMAT)
    const completedEnd = dayjs().subtract(completedEndDays, "days").format(DATETIME_FORMAT)
    const activeStart = dayjs().subtract(activeDays, "days").format(DATETIME_FORMAT)

    renderStats({
      selectedSubstance: getSubstance({
        streaks: [{ endDate: completedEnd, startDate: completedStart }, { startDate: activeStart }]
      })
    })

    const user = userEvent.setup()

    const daysLabel = screen.getByText("DAYS SOBER")
    const card = daysLabel.closest(".mantine-Paper-root")
    const infoIcon = card?.querySelector("svg.tabler-icon-info-circle-filled")

    expect(infoIcon).not.toBeNull()

    if (infoIcon) {
      await user.hover(infoIcon)
    }

    expect(await screen.findByText(`Longest Streak: ${longestDays} Days`)).toBeInTheDocument()
  })
})
