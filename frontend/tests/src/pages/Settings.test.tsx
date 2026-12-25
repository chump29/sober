// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { act, type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { type UserEvent, userEvent } from "@testing-library/user-event"
import { default as dayjs } from "dayjs"
import { type Cache, SWRConfig, unstable_serialize } from "swr"
import { match, P } from "ts-pattern"

import { Endpoint, HttpMethod } from "../../../src/constants/endpoints.ts"
import { StatsType } from "../../../src/constants/metrics.ts"
import { CostType } from "../../../src/constants/substances.ts"
import { AvatarType } from "../../../src/constants/ui.ts"
import { Settings } from "../../../src/pages/Settings.tsx"
import { type SharedProps } from "../../../src/types/shared.ts"
import { defaultSubstance } from "../../../src/types/substances.ts"
import { getKeyByValue, getRandomSeed, isDefined } from "../../../src/utils/helpers.ts"
import { type Substance, SubstanceSchema, type User, UserSchema, validate } from "../../../src/utils/schemas.ts"
import { getSubstance, HttpStatus, toDisplay } from "../utils/helpers.ts"

const showNotificationMock = mock((): void => undefined)
mock.module(
  "@mantine/notifications",
  (): Record<string, unknown> => ({
    showNotification: showNotificationMock
  })
)

const Substances = (): JSX.Element => <div data-testid="substances" />
mock.module(
  "../../../src/components/Substances.tsx",
  (): Record<string, unknown> => ({
    Substances
  })
)

let substance: Substance
let setSelectedSubstance: ReturnType<typeof mock>
let currentUser: Nullable<string>
let fetchResponse: Nullable<Substance>
let userProfile: Nullable<User> = null
let userFetchResponse: Nullable<User> = null
let lastRequest: Nullable<Request> = null
let user: UserEvent

const origin: string = location.origin === "null" ? "http://localhost" : location.origin
const fetchMock = mock(async (endpoint: string | URL | Request, config?: RequestInit): Promise<Response> => {
  if (typeof endpoint !== "string") {
    throw new Error("Expected fetch endpoint to be a string")
  }

  const url = new URL(endpoint, origin)

  lastRequest = new Request(url, config)

  await Promise.resolve()

  return match<string, Response>(url.pathname)
    .with(P.string.includes(Endpoint.UpdateSubstance), () =>
      fetchResponse === null ? new Response(null, { status: HttpStatus.NOT_FOUND }) : Response.json(fetchResponse)
    )
    .with(P.string.endsWith(Endpoint.UpdateUser), () =>
      userFetchResponse === null
        ? new Response(null, { status: HttpStatus.NOT_FOUND })
        : Response.json(userFetchResponse)
    )
    .otherwise((s: string): never => {
      throw new Error(`Invalid API call: ${s}`)
    })
})
globalThis.fetch = Object.assign(fetchMock, {
  preconnect: fetch.preconnect
})

const renderSettings = (overrides: Partial<SharedProps> = {}): void => {
  const props = {
    allSubstances: [substance],
    selectedSubstance: substance,
    setSelectedSubstance,
    substances: [toDisplay(substance)],
    user: currentUser,
    ...overrides
  }

  const cache: Cache = new Map()
  if (isDefined(props.user) && isDefined(userProfile)) {
    cache.set(unstable_serialize([Endpoint.User, props.user]), { data: userProfile })
  }

  act((): void => {
    render(
      <SWRConfig value={{ provider: (): Cache => cache }}>
        <Settings {...props} />
      </SWRConfig>,
      { wrapper: MantineProvider }
    )
  })
}

const selectOption = async (label: string, optionLabel: string): Promise<void> => {
  await user.click(screen.getByLabelText(label, { selector: "input:not([type='hidden'])" }))
  await user.click(await screen.findByText(optionLabel))
}

const getCostInput = (): HTMLElement =>
  screen.getByRole("textbox", {
    name: `Cost Per ${getKeyByValue(CostType, substance.costType)}`
  })

const RE_COST_PER = /Cost Per/v
const RE_SHOW_COIN = /Show Coin/v
const RE_SHOW_DECIMALS = /Show Decimals/v
const RE_SHOW_COST = /Show Cost/v
const RE_AVATAR_SEED = /^[\da-f]{32}$/v
const RE_PREFERENCES = /Preferences$/v

beforeEach((): void => {
  user = userEvent.setup()

  substance = getSubstance({
    cost: Number(fake.finance.amount({ dec: 2, max: 100, min: 10 })),
    costType: CostType.Day,
    showCoin: true,
    showCost: true,
    showDecimals: true,
    statsType: StatsType.None
  })

  fetchResponse = substance
  lastRequest = null

  currentUser = fake.internet.jwt()
  setSelectedSubstance = mock((): undefined => undefined)

  const baseUser = validate(
    {
      avatarSeed: null,
      avatarType: AvatarType.Glass,
      email: fake.internet.email(),
      name: fake.person.firstName(),
      seen: dayjs(fake.date.recent()).utc().toISOString(),
      user: currentUser
    },
    UserSchema
  )
  userProfile = baseUser
  userFetchResponse = baseUser
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Settings", (): void => {
  test("displays substances and header", (): void => {
    renderSettings()

    expect(screen.getByTestId("substances")).toBeInTheDocument()
    expect(screen.getByText("SETTINGS")).toBeInTheDocument()
    expect(screen.getByText("Customize these settings to your preference")).toBeInTheDocument()
  })

  test("hides substance preferences when there are no substances", (): void => {
    renderSettings({
      allSubstances: [],
      selectedSubstance: defaultSubstance,
      substances: []
    })

    expect(screen.queryByText(RE_PREFERENCES)).toBeNull()
    expect(screen.queryByLabelText("Stats Type", { selector: "input:not([type='hidden'])" })).toBeNull()
    expect(screen.getByText("Account Profile")).toBeInTheDocument()
  })

  // * NOTE: StatsType.Smoking has same logic
  test("changes statsType to Alcohol", async (): Promise<void> => {
    const updated = {
      ...substance,
      statsType: StatsType.Alcohol
    }

    fetchResponse = updated

    await renderSettings()

    await selectOption("Stats Type", getKeyByValue(StatsType, StatsType.Alcohol))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        statsType: StatsType.Alcohol
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Stats Type updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("hides showCoin when statsType is not Alcohol", async (): Promise<void> => {
    await renderSettings({
      selectedSubstance: getSubstance({ showCoin: true, statsType: StatsType.Smoking })
    })

    expect(screen.queryByLabelText(RE_SHOW_COIN)).toBeNull()
  })

  test("toggles showCoin", async (): Promise<void> => {
    const alcoholSubstance = {
      ...substance,
      statsType: StatsType.Alcohol
    }

    const updated = {
      ...alcoholSubstance,
      showCoin: false
    }

    fetchResponse = updated

    await renderSettings({ selectedSubstance: alcoholSubstance })

    const toggle = screen.getByLabelText(RE_SHOW_COIN)

    expect(toggle).toBeChecked()

    await user.click(toggle)

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateSubstance}/${alcoholSubstance.id}`)
    expect(lastRequest?.method).toBe(HttpMethod.PATCH)
    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        showCoin: false
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Show Coin updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("toggles showDecimals", async (): Promise<void> => {
    const updated = {
      ...substance,
      showDecimals: false
    }

    fetchResponse = updated

    await renderSettings()

    const toggle = screen.getByLabelText(RE_SHOW_DECIMALS)

    expect(toggle).toBeChecked()

    await user.click(toggle)

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        showDecimals: false
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Show Decimals updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("toggles showCost", async (): Promise<void> => {
    const updated = {
      ...substance,
      showCost: false
    }

    fetchResponse = updated

    await renderSettings()

    const toggle = screen.getByLabelText(RE_SHOW_COST)

    expect(toggle).toBeChecked()

    await user.click(toggle)

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        showCost: false
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Show Cost updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("hides cost", async (): Promise<void> => {
    await renderSettings({ selectedSubstance: getSubstance({ showCost: false }) })

    expect(screen.queryByLabelText(RE_COST_PER)).toBeNull()
    expect(screen.queryByLabelText("Cost Frequency")).toBeNull()
  })

  test("shows cost error", async (): Promise<void> => {
    await renderSettings({ selectedSubstance: getSubstance({ cost: 0, costType: substance.costType, showCost: true }) })

    expect(screen.getByText("Cost must be greater than zero")).toBeInTheDocument()

    fireEvent.blur(getCostInput())

    expect(fetch).not.toHaveBeenCalled()
  })

  test("changes cost", async (): Promise<void> => {
    const newCost = Number(fake.finance.amount({ dec: 2, max: 200, min: 101 }))

    const updated = {
      ...substance,
      cost: newCost
    }

    fetchResponse = updated

    await renderSettings()

    const input = getCostInput()

    fireEvent.change(input, { target: { value: String(newCost) } })

    fireEvent.blur(input)

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        cost: newCost
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Cost updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("clears cost", async (): Promise<void> => {
    await renderSettings()

    const input = getCostInput()

    fireEvent.change(input, { target: { value: "" } })

    expect(screen.getByText("Cost must be greater than zero")).toBeInTheDocument()

    fireEvent.blur(input)

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("updates costType", async (): Promise<void> => {
    const updated = {
      ...substance,
      costType: CostType.Month
    }

    fetchResponse = updated

    await renderSettings()

    await selectOption("Cost Frequency", getKeyByValue(CostType, CostType.Month))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual(
      expect.objectContaining({
        costType: CostType.Month
      })
    )

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(updated, SubstanceSchema))
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `Cost Frequency updated for ${updated.name}.`,
        title: "Setting Updated"
      })
    )
  })

  test("does not update substance when user is null", async (): Promise<void> => {
    await renderSettings({ user: null })

    await user.click(screen.getByLabelText(RE_SHOW_DECIMALS))

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("does not call setSelectedSubstance when fetchClient returns null", async (): Promise<void> => {
    fetchResponse = null

    await renderSettings()

    await user.click(screen.getByLabelText(RE_SHOW_DECIMALS))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: `Could not update Show Decimals for ${substance.name}`,
        title: "Setting Update Failed"
      })
    )
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("syncs cost when cost or selectedSubstance changes", (): void => {
    const props = {
      allSubstances: [substance],
      selectedSubstance: substance,
      setSelectedSubstance,
      substances: [toDisplay(substance)],
      user: currentUser
    }

    const { rerender } = render(<Settings {...props} />, { wrapper: MantineProvider })

    const input = getCostInput()

    fireEvent.change(input, { target: { value: "0" } })

    expect(input).toHaveValue("$ 0.00")

    // Switching to another substance with the exact same cost still resets unsaved input
    rerender(
      <Settings
        {...props}
        selectedSubstance={{
          ...substance,
          id: (substance.id ?? 1) + 1
        }}
      />
    )

    expect(input).toHaveValue(`$ ${substance.cost.toFixed(2)}`)
  })

  test("changes avatarType", async (): Promise<void> => {
    const updatedUser = validate(
      {
        ...userProfile,
        avatarType: AvatarType.Waves
      },
      UserSchema
    )

    userFetchResponse = updatedUser

    await renderSettings()

    await selectOption("Avatar Type", getKeyByValue(AvatarType, AvatarType.Waves))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateUser}`)
    expect(lastRequest?.method).toBe(HttpMethod.PATCH)
    expect(await lastRequest?.json()).toStrictEqual({
      avatarType: AvatarType.Waves
    })

    await waitFor((): void => {
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: "Avatar Type updated.",
          title: "Setting Updated"
        })
      )
    })
  })

  test("shows error notification when avatarType update fails", async (): Promise<void> => {
    userFetchResponse = null

    await renderSettings()

    await selectOption("Avatar Type", getKeyByValue(AvatarType, AvatarType.Waves))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Could not update Avatar Type",
        title: "Setting Update Failed"
      })
    )
  })

  test("displays empty avatar seed and disables Clear when seed is null", async (): Promise<void> => {
    await renderSettings()

    expect(screen.getByLabelText("Avatar Seed")).toHaveValue("")
    expect(screen.getByRole("button", { name: "Randomize" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled()
  })

  test("randomizes avatar seed", async (): Promise<void> => {
    const generatedSeed = getRandomSeed()
    const updatedUser = validate(
      {
        ...userProfile,
        avatarSeed: generatedSeed
      },
      UserSchema
    )

    userFetchResponse = updatedUser

    await renderSettings()

    await user.click(screen.getByRole("button", { name: "Randomize" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(lastRequest?.url).toContain(`/api/${Endpoint.UpdateUser}`)
    expect(lastRequest?.method).toBe(HttpMethod.PATCH)
    expect(await lastRequest?.json()).toStrictEqual({
      avatarSeed: expect.stringMatching(RE_AVATAR_SEED)
    })

    await waitFor((): void => {
      expect(screen.getByLabelText("Avatar Seed")).toHaveValue(generatedSeed)
    })

    expect(screen.getByRole("button", { name: "Clear" })).toBeEnabled()
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: "Avatar Seed randomized.",
        title: "Setting Updated"
      })
    )
  })

  test("clears avatar seed", async (): Promise<void> => {
    const existingSeed = getRandomSeed()

    userProfile = validate(
      {
        ...userProfile,
        avatarSeed: existingSeed
      },
      UserSchema
    )

    userFetchResponse = validate(
      {
        ...userProfile,
        avatarSeed: null
      },
      UserSchema
    )

    await renderSettings()

    expect(screen.getByLabelText("Avatar Seed")).toHaveValue(existingSeed)

    await user.click(screen.getByRole("button", { name: "Clear" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(await lastRequest?.json()).toStrictEqual({
      avatarSeed: null
    })

    await waitFor((): void => {
      expect(screen.getByLabelText("Avatar Seed")).toHaveValue("")
    })

    expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled()
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: "Avatar Seed cleared.",
        title: "Setting Updated"
      })
    )
  })

  test("shows error notification when avatar seed update fails", async (): Promise<void> => {
    userFetchResponse = null

    await renderSettings()

    await user.click(screen.getByRole("button", { name: "Randomize" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Could not update Avatar Seed",
        title: "Setting Update Failed"
      })
    )
  })

  test("does not update avatar seed when user is null", async (): Promise<void> => {
    await renderSettings({ user: null })

    await user.click(screen.getByRole("button", { name: "Randomize" }))

    expect(fetch).not.toHaveBeenCalled()
  })

  test("defaults avatarType select to Glass when user profile is not cached", async (): Promise<void> => {
    userProfile = null

    await renderSettings()

    expect(screen.getByLabelText("Avatar Type", { selector: "input:not([type='hidden'])" })).toHaveValue(
      getKeyByValue(AvatarType, AvatarType.Glass)
    )
  })

  test("does not update avatarType when user is null", async (): Promise<void> => {
    await renderSettings({ user: null })

    await selectOption("Avatar Type", getKeyByValue(AvatarType, AvatarType.Waves))

    expect(fetch).not.toHaveBeenCalled()
  })
})
