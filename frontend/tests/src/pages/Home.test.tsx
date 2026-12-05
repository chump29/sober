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
import { Endpoint, HttpMethod, Metric, validate } from "../../../src/utils/index.ts"
import { type ICost } from "../../../src/utils/interfaces/ICost.ts"
import { defaultValues, type IDisplayStats } from "../../../src/utils/interfaces/IDisplay.ts"
import { type ISubstance, SubstanceSchema } from "../../../src/utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../../../src/utils/interfaces/ISubstancesProps.ts"
import { DATETIME_FORMAT, DATETIME_MANTINE, DateTimeSchema, StatsType } from "../../../src/utils/schemas.ts"
import { getSubstance, toDisplay } from "../utils/helpers.ts"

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

const date = dayjs(fake.date.past()).format(DATETIME_MANTINE)

interface IDateTimePickerMockProps {
  disabled?: boolean
  onChange?: (value: Nullable<string>) => void
  timePickerProps?: {
    leftSection?: JSX.Element
  }
  value?: string
}
const DateTimePicker = ({ disabled, onChange, timePickerProps, value }: IDateTimePickerMockProps): JSX.Element => (
  <div data-testid="date-time-picker">
    <button disabled={disabled} type="button">
      {value ? dayjs(value).format(DATETIME_FORMAT) : ""}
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
let lastRequest: Nullable<Request> = null

const fetch = fetchMock.enableMocks().mockResponse((req: Request): Response => {
  lastRequest = req

  return match<string, Response>(new URL(req.url).pathname)
    .with(P.string.includes(Endpoint.UpdateSubstance), () =>
      fetchResponse === null ? new Response(null, { status: 404 }) : Response.json(fetchResponse)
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

const reBasedOn = /Based on/u
const reCostType = /per (?:day|week|month|year)/u
let yearRegex: RegExp

beforeEach((): void => {
  const pastDate = dayjs(fake.date.past())

  yearRegex = new RegExp(String(pastDate.year()), "u")

  substance = getSubstance({
    date: pastDate.format(DATETIME_FORMAT),
    showCoin: true,
    showCost: true,
    showTime: true,
    statsType: StatsType.Alcohol
  })

  fetchResponse = substance

  lastRequest = null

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

    for (const m of Object.values(Metric)) {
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
    expect(screen.getByText(reBasedOn)).toBeInTheDocument()
    expect(screen.getByText(`$${currentCost?.costPer.toFixed(2)}`, { exact: false })).toBeInTheDocument()
    expect(screen.getByText(reCostType)).toBeInTheDocument()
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
    renderHome({ selectedSubstance: getSubstance({ date: substance.date, name: "" }) })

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
      date: dayjs(date).format(DATETIME_FORMAT)
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Trigger Date Change" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(lastRequest?.method).toBe(HttpMethod.PUT)
    expect(await lastRequest?.json()).toStrictEqual(expect.objectContaining({ date: expectedDate }))

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(hideNotificationMock).toHaveBeenCalledWith("setDate")
      expect(hideNotificationMock).toHaveBeenCalledWith("update")
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Updated"),
          title: "Saved"
        })
      )
    })
  })

  test("unchecks set time", async (): Promise<void> => {
    const updated: ISubstance = {
      ...substance,
      date: dayjs(substance.date).startOf("day").format(DATETIME_FORMAT),
      showTime: false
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
          title: "Saved"
        })
      )
    })

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(lastRequest?.method).toBe(HttpMethod.PUT)
    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        date: validate(updated.date, DateTimeSchema),
        showTime: false
      })
    )
  })

  test("checks set time", async (): Promise<void> => {
    substance = {
      ...substance,
      showTime: false
    }

    const updated = {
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
          title: "Saved"
        })
      )
    })

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(lastRequest?.method).toBe(HttpMethod.PUT)
    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        showTime: true
      })
    )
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
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(setSelectedSubstance).not.toHaveBeenCalled()
    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Update Failed" }))
  })

  test("changes time on same day", async (): Promise<void> => {
    const newTime = dayjs(substance.date)
      .hour((dayjs(substance.date).hour() + 1) % 24)
      .format(DATETIME_FORMAT)

    const updated: ISubstance = {
      ...substance,
      date: newTime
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
          title: "Saved"
        })
      )
    })
  })

  test("disables reset button when selectedSubstance has no name", (): void => {
    renderHome({ selectedSubstance: getSubstance({ date: substance.date, name: "" }) })

    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled()
  })

  test("cancels reset modal without updating", async (): Promise<void> => {
    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset" }))

    expect(await screen.findByText("Reset Substance")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("resets sober date and time", async (): Promise<void> => {
    const updated: ISubstance = {
      ...substance,
      date: dayjs().format(DATETIME_FORMAT),
      showTime: true
    }

    fetchResponse = updated

    renderHome()

    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Reset" }))

    const confirmButtons = await screen.findAllByRole("button", { name: "Reset" })

    const confirmButton = confirmButtons.at(-1)

    expect(confirmButton).toBeDefined()

    if (confirmButton) {
      await user.click(confirmButton)
    }

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${substance.id}`)
    expect(lastRequest?.method).toBe(HttpMethod.PUT)
    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        showTime: true
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
      expect(hideNotificationMock).toHaveBeenCalledWith("update")
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: expect.stringContaining("Reset"),
          title: "Saved"
        })
      )
    })
  })
})
