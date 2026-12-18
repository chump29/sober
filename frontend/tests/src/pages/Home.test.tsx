// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { render, screen, waitFor } from "@testing-library/react"
import { type UserEvent, userEvent } from "@testing-library/user-event"
import { default as dayjs } from "dayjs"
import { default as fetchMock } from "jest-fetch-mock"
import { type Cache, SWRConfig } from "swr"
import { match, P } from "ts-pattern"

import { Home } from "../../../src/pages/Home.tsx"
import { Endpoint, getObjectValues, HttpMethod, isDefined, Metric, validate } from "../../../src/utils/index.ts"
import { type ICost } from "../../../src/utils/interfaces/ICost.ts"
import { defaultValues, type IDisplayStats } from "../../../src/utils/interfaces/IDisplay.ts"
import { getStartDate, type ISubstance, SubstanceSchema } from "../../../src/utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../../../src/utils/interfaces/ISubstancesProps.ts"
import {
  DATETIME_FORMAT,
  DATETIME_MANTINE,
  DateTimeSchema,
  StatsType,
  UpdateStreakSchema
} from "../../../src/utils/schemas.ts"
import { getSubstance, HttpStatus, toDisplay } from "../utils/helpers.ts"

type MockComponent = Record<string, unknown>

const Substances = (): JSX.Element => <div data-testid="substances" />
mock.module(
  "../../../src/components/Substances.tsx",
  (): MockComponent => ({
    Substances
  })
)

const Coin = (): JSX.Element => <div data-testid="coin" />
mock.module(
  "../../../src/components/Coin.tsx",
  (): MockComponent => ({
    Coin
  })
)

const showNotificationMock = mock((): void => undefined)
const hideNotificationMock = mock((): void => undefined)
mock.module(
  "@mantine/notifications",
  (): MockComponent => ({
    hideNotification: hideNotificationMock,
    showNotification: showNotificationMock
  })
)

const date = dayjs(fake.date.recent({ days: 5 })).format(DATETIME_MANTINE)

interface IDateTimePickerMockProps {
  disabled?: boolean
  minDate?: Date
  onChange?: (value: Nullable<string>) => void
  timePickerProps?: {
    leftSection?: JSX.Element
  }
  value?: string
}
const DateTimePicker = ({
  disabled,
  minDate,
  onChange,
  timePickerProps,
  value
}: IDateTimePickerMockProps): JSX.Element => (
  <div data-testid="date-time-picker">
    <button disabled={disabled} type="button">
      {isDefined(value) ? dayjs(value).format(DATETIME_FORMAT) : ""}
    </button>
    <button
      onClick={(): void => {
        onChange?.(null)
      }}
      type="button">
      Trigger Null Date
    </button>
    <button
      onClick={(): void => {
        onChange?.("invalid-date")
      }}
      type="button">
      Trigger Invalid Date
    </button>
    <button
      onClick={(): void => {
        onChange?.(date)
      }}
      type="button">
      Trigger Date Change
    </button>
    <button
      onClick={(): void => {
        onChange?.(dayjs().add(2, "days").format(DATETIME_MANTINE))
      }}
      type="button">
      Trigger Future Date
    </button>
    <button
      onClick={(): void => {
        if (minDate) {
          onChange?.(dayjs(minDate).subtract(2, "days").format(DATETIME_MANTINE))
        }
      }}
      type="button">
      Trigger Before Min Date
    </button>
    <button
      onClick={(): void => {
        onChange?.(
          dayjs(value)
            .hour((dayjs(value).hour() + 1) % 24)
            .format(DATETIME_MANTINE)
        )
      }}
      type="button">
      Trigger Time Change
    </button>
    {timePickerProps?.leftSection}
  </div>
)
mock.module(
  "@mantine/dates",
  (): MockComponent => ({
    DateTimePicker
  })
)

let currentCost: Nullable<ICost> = null

let currentMetrics: IDisplayStats = { ...defaultValues }

mock.module(
  "../../../src/utils/displayStore.ts",
  (): MockComponent => ({
    useCost: (): Nullable<ICost> => currentCost,
    useDays: (): number => currentMetrics.days,
    useFortnights: (): number => currentMetrics.fortnights,
    useHours: (): number => currentMetrics.hours,
    useMinutes: (): number => currentMetrics.minutes,
    useMonths: (): number => currentMetrics.months,
    useSeconds: (): number => currentMetrics.seconds,
    useWeeks: (): number => currentMetrics.weeks,
    useYears: (): number => currentMetrics.years
  })
)

let substance: ISubstance
let setSelectedSubstance: ReturnType<typeof mock>
let currentUser: Nullable<string>
let fetchResponse: Nullable<ISubstance>
let requests: Request[] = []

const RE_UPDATE_STREAK = /\/substances\/update\/\d+\/streak$/v

const fetch = fetchMock.enableMocks().mockResponse((req: Request): Response => {
  requests.push(req)

  return match<string, Response>(new URL(req.url).pathname)
    .with(P.string.includes(Endpoint.ResetSubstance), () =>
      fetchResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(fetchResponse)
    )
    .with(P.string.regex(RE_UPDATE_STREAK), () =>
      fetchResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(fetchResponse)
    )
    .with(P.string.includes(Endpoint.UpdateSubstance), () =>
      fetchResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(fetchResponse)
    )
    .otherwise((s: string): never => {
      throw new Error(`Invalid API call: ${s}`)
    })
})

const renderHome = (overrides: Partial<ISubstancesProps> = {}): void => {
  const props = {
    allSubstances: [substance],
    selectedSubstance: substance,
    setSelectedSubstance,
    substances: [toDisplay(substance)],
    user: currentUser,
    ...overrides
  }

  render(
    <SWRConfig value={{ provider: (): Cache => new Map() }}>
      <Home {...props} />
    </SWRConfig>,
    { wrapper: MantineProvider }
  )
}

const RE_BASED_ON = /Based on/v
const RE_COST_TYPE = /per (?:day|week|month|year)/v
let yearRegex: RegExp

beforeEach((): void => {
  const pastDate = dayjs(fake.date.past({ years: 1 }))

  yearRegex = new RegExp(String(pastDate.year()), "u")

  substance = getSubstance({
    showCoin: true,
    showCost: true,
    showTime: true,
    statsType: StatsType.Alcohol,
    streaks: [{ startDate: pastDate.format(DATETIME_FORMAT) }]
  })

  fetchResponse = substance

  requests = []

  currentUser = fake.internet.jwt()

  setSelectedSubstance = mock((): undefined => undefined)

  currentCost = {
    cost: Number(fake.finance.amount({ dec: 2, max: 999, min: 100 })),
    costPer: Number(fake.finance.amount({ dec: 2, max: 50, min: 5 })),
    costType: fake.helpers.arrayElement(["day", "week", "month", "year"])
  }

  currentMetrics = {
    days: fake.number.int({ max: 29, min: 20 }),
    fortnights: 0,
    hours: fake.number.int({ max: 49, min: 40 }),
    minutes: fake.number.int({ max: 69, min: 60 }),
    months: fake.number.int({ max: 19, min: 11 }),
    seconds: fake.number.int({ max: 9999, min: 1000 }),
    weeks: fake.number.int({ max: 99, min: 80 }),
    years: 0
  }
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Home", (): void => {
  test("displays substances", (): void => {
    renderHome()

    expect(screen.getByTestId("substances")).toBeInTheDocument()
  })

  test("displays header and all metrics", (): void => {
    renderHome()

    expect(screen.getByText("SOBER SINCE")).toBeInTheDocument()

    for (const m of getObjectValues(Metric)) {
      expect(screen.getByText(m.toUpperCase())).toBeInTheDocument()
    }
  })

  test("displays non-zero metrics", (): void => {
    renderHome()

    expect(screen.getByText(currentMetrics.seconds.toLocaleString())).toBeInTheDocument()
    expect(screen.getByText(String(currentMetrics.minutes))).toBeInTheDocument()
    expect(screen.getByText(String(currentMetrics.hours))).toBeInTheDocument()
    expect(screen.getByText(String(currentMetrics.days))).toBeInTheDocument()
    expect(screen.getByText(String(currentMetrics.weeks))).toBeInTheDocument()
    expect(screen.getByText(String(currentMetrics.months))).toBeInTheDocument()
  })

  test("displays savings", async (): Promise<void> => {
    renderHome()

    expect(screen.getByText("ESTIMATED SAVINGS")).toBeInTheDocument()
    expect(await screen.findByText(`$${currentCost?.cost.toFixed(2)}`)).toBeInTheDocument()
    expect(screen.getByText(RE_BASED_ON)).toBeInTheDocument()
    expect(screen.getByText(`$${currentCost?.costPer.toFixed(2)}`, { exact: false })).toBeInTheDocument()
    expect(screen.getByText(RE_COST_TYPE)).toBeInTheDocument()
  })

  test("hides savings when showCost is false", (): void => {
    renderHome({ selectedSubstance: getSubstance({ showCost: false }) })

    expect(screen.queryByText("ESTIMATED SAVINGS")).toBeNull()
  })

  test("hides savings when cost is null", (): void => {
    currentCost = null

    renderHome()

    expect(screen.queryByText("ESTIMATED SAVINGS")).toBeNull()
  })

  test("displays coin button when alcohol, showCoin is true, and months > 0", (): void => {
    renderHome()

    expect(screen.getByTestId("coin")).toBeInTheDocument()
  })

  test("hides coin button when statsType is not alcohol", (): void => {
    renderHome({
      selectedSubstance: getSubstance({ showCoin: true, statsType: StatsType.Smoking })
    })

    expect(screen.queryByTestId("coin")).toBeNull()
  })

  test("hides coin button when showCoin is false", (): void => {
    renderHome({ selectedSubstance: getSubstance({ showCoin: false, statsType: StatsType.Alcohol }) })

    expect(screen.queryByTestId("coin")).toBeNull()
  })

  test("hides coin when months is 0", (): void => {
    currentMetrics.months = 0

    renderHome()

    expect(screen.queryByTestId("coin")).toBeNull()
  })

  test("disables date picker when selectedSubstance has no name", (): void => {
    renderHome({ selectedSubstance: getSubstance({ name: "", streaks: substance.streaks }) })

    expect(screen.getByRole("button", { name: yearRegex })).toBeDisabled()
  })

  const openDatePicker = async (user?: UserEvent): Promise<UserEvent> => {
    const u = user ?? userEvent.setup()

    await u.click(screen.getByRole("button", { name: yearRegex }))

    return u
  }

  test("changes date", async (): Promise<void> => {
    const expectedDate = validate(dayjs(date).format(DATETIME_FORMAT), DateTimeSchema)

    const updated: ISubstance = {
      ...substance,
      streaks: [{ startDate: dayjs(date).format(DATETIME_FORMAT) }]
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Date Change" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    const expectedEndpoint = Endpoint.UpdateStreak.replace("{id}", String(substance.id))

    expect(requests.at(-1)?.url).toContain(`/api/${expectedEndpoint}`)
    expect(requests.at(-1)?.method).toBe(HttpMethod.PATCH)
    expect(await requests.at(-1)?.json()).toStrictEqual({ startDate: expectedDate })

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(hideNotificationMock).toHaveBeenCalledWith("setDate")
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Updated"),
          title: "Updated"
        })
      )
    })
  })

  test("clamps date to previous streak endDate when selected date is earlier", async (): Promise<void> => {
    const THIRTY = 30
    const TEN = 10
    const FIVE = 5

    const completedStart = dayjs().subtract(THIRTY, "days").format(DATETIME_FORMAT)
    const completedEnd = dayjs().subtract(TEN, "days").format(DATETIME_FORMAT)
    const activeStart = dayjs().subtract(FIVE, "days").format(DATETIME_FORMAT)

    substance = {
      ...substance,
      streaks: [{ endDate: completedEnd, startDate: completedStart }, { startDate: activeStart }]
    }

    const expectedClamped = validate(completedEnd, DateTimeSchema)

    const updated: ISubstance = {
      ...substance,
      streaks: [{ endDate: completedEnd, startDate: completedStart }, { startDate: completedEnd }]
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Before Min Date" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await requests.at(-1)?.json()).toStrictEqual({ startDate: expectedClamped })
  })

  test("unchecks set time", async (): Promise<void> => {
    const startDate = getStartDate(substance)
    const midnightDate = dayjs(startDate).startOf("day").format(DATETIME_FORMAT)
    const updated: ISubstance = {
      ...substance,
      showTime: false,
      streaks: [{ startDate: midnightDate }]
    }

    fetchResponse = updated

    renderHome()

    const user = await openDatePicker()

    const checkbox = await screen.findByRole("checkbox")

    expect(checkbox).toBeChecked()

    await user.click(checkbox)

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Updated"),
          title: "Updated"
        })
      )
    })

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(2)
    })

    expect(requests[0]?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(requests[0]?.method).toBe(HttpMethod.PATCH)
    expect(await requests[0]?.json()).toStrictEqual(expect.objectContaining({ showTime: false }))

    const expectedStreakEndpoint = Endpoint.UpdateStreak.replace("{id}", String(substance.id))

    expect(requests[1]?.url).toContain(`/api/${expectedStreakEndpoint}`)
    expect(requests[1]?.method).toBe(HttpMethod.PATCH)
    expect(await requests[1]?.json()).toStrictEqual({
      startDate: validate(midnightDate, DateTimeSchema)
    })
  })

  test("checks set time", async (): Promise<void> => {
    substance = {
      ...substance,
      showTime: false
    }

    const updated: ISubstance = {
      ...substance,
      showTime: true
    }

    fetchResponse = updated

    renderHome()

    const user = await openDatePicker()

    const checkbox = await screen.findByRole("checkbox")

    expect(checkbox).not.toBeChecked()

    await user.click(checkbox)

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Updated"),
          title: "Updated"
        })
      )
    })

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(2)
    })

    expect(requests[0]?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(requests[0]?.method).toBe(HttpMethod.PATCH)
    expect(await requests[0]?.json()).toStrictEqual(expect.objectContaining({ showTime: true }))
  })

  test("does not update substance when user is null", async (): Promise<void> => {
    renderHome({ user: null })

    const user = await openDatePicker()

    await user.click(await screen.findByRole("checkbox"))

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("does not update substance when date validation fails or is null", async (): Promise<void> => {
    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Null Date" }))

    await user.click(screen.getByRole("button", { name: "Trigger Invalid Date" }))

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("does not call setSelectedSubstance when fetchClient returns null", async (): Promise<void> => {
    fetchResponse = null

    renderHome()

    const user = await openDatePicker()

    await user.click(await screen.findByRole("checkbox"))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(2)
    })

    expect(setSelectedSubstance).not.toHaveBeenCalled()
    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Update Failed" }))
  })

  test("changes time on same day", async (): Promise<void> => {
    const currentStart = getStartDate(substance)

    const newTime = dayjs(currentStart)
      .hour((dayjs(currentStart).hour() + 1) % 24)
      .format(DATETIME_FORMAT)

    const updated: ISubstance = {
      ...substance,
      streaks: [{ startDate: newTime }]
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Time Change" }))

    await waitFor((): void => {
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Updated"),
          title: "Updated"
        })
      )
    })
  })

  test("disables reset button when selectedSubstance has no name", (): void => {
    renderHome({ selectedSubstance: getSubstance({ name: "", streaks: substance.streaks }) })

    expect(screen.getByRole("button", { name: "Reset Streak" })).toBeDisabled()
  })

  test("cancels reset modal without updating", async (): Promise<void> => {
    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset Streak" }))

    expect(await screen.findByText("Reset Substance Streak")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("resets sober date and time", async (): Promise<void> => {
    const updated: ISubstance = {
      ...substance,
      streaks: [{ startDate: dayjs().format(DATETIME_FORMAT) }]
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset Streak" }))

    const confirmButtons = await screen.findAllByRole("button", { name: "Reset" })

    const confirmButton = confirmButtons.at(-1)

    expect(confirmButton).toBeDefined()

    if (confirmButton) {
      await user.click(confirmButton)
    }

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(requests.at(-1)?.url).toContain(`/api/${Endpoint.ResetSubstance}/${substance.id}`)
    expect(requests.at(-1)?.method).toBe(HttpMethod.PATCH)

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining("Reset streak"),
          title: "Reset Streak"
        })
      )
    })
  })

  test("shows error notification when reset fails", async (): Promise<void> => {
    fetchResponse = null

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset Streak" }))

    const confirmButtons = await screen.findAllByRole("button", { name: "Reset" })

    const confirmButton = confirmButtons.at(-1)

    if (confirmButton) {
      await user.click(confirmButton)
    }

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(setSelectedSubstance).not.toHaveBeenCalled()
    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Reset Streak Failed" }))
  })

  test("does not reset substance when user is null", async (): Promise<void> => {
    renderHome({ user: null })

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset Streak" }))

    const confirmButtons = await screen.findAllByRole("button", { name: "Reset Streak" })

    const confirmButton = confirmButtons.at(-1)

    if (confirmButton) {
      await user.click(confirmButton)
    }

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("clamps future date to current time", async (): Promise<void> => {
    const updated: ISubstance = {
      ...substance,
      streaks: [{ startDate: dayjs().format(DATETIME_FORMAT) }]
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Future Date" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    const body = validate(await requests.at(-1)?.json(), UpdateStreakSchema)

    expect(dayjs(body?.startDate).isAfter(dayjs())).toBe(false)
    expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
  })
})
