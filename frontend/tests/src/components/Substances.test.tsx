// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { createTheme, MantineProvider, Modal } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { fireEvent, type RenderResult, render, screen, waitFor, within } from "@testing-library/react"
import { type UserEvent, userEvent } from "@testing-library/user-event"
import { type Cache, SWRConfig } from "swr"
import { match, P } from "ts-pattern"

import { Substances } from "../../../src/components/Substances.tsx"
import { Endpoint, HttpMethod } from "../../../src/constants/endpoints.ts"
import { EMPTY } from "../../../src/constants/shared.ts"
import { MAX_SUBSTANCES, Pattern } from "../../../src/constants/ui.ts"
import { type SharedProps } from "../../../src/types/shared.ts"
import { defaultSubstance, type SubstanceDisplay } from "../../../src/types/substances.ts"
import { titleCase } from "../../../src/utils/helpers.ts"
import { type Substance, SubstanceSchema, validate } from "../../../src/utils/schemas.ts"
import { getSubstance, HttpStatus, toDisplay } from "../utils/helpers.ts"

const vibrateMock = mock((): boolean => true)

let substance = getSubstance()

const origin: string = location.origin === "null" ? "http://localhost" : location.origin
const fetchMock = mock(async (endpoint: string | URL | Request): Promise<Response> => {
  if (typeof endpoint !== "string") {
    throw new Error("Expected fetch endpoint to be a string")
  }

  await Promise.resolve()

  return match(new URL(endpoint, origin).pathname)
    .returnType<Response>()
    .with(P.string.endsWith(Endpoint.AddSubstance), P.string.includes(Endpoint.UpdateSubstance), () =>
      Response.json(substance)
    )
    .with(P.string.includes(Endpoint.DeleteSubstance), () => new Response(null, { status: HttpStatus.OK }))
    .otherwise((s: string): never => {
      throw new Error(`Invalid API call: ${s}`)
    })
})
globalThis.fetch = Object.assign(fetchMock, {
  preconnect: fetch.preconnect
})

type MockComponent = Record<string, unknown>

const showNotificationMock = mock((): void => undefined)
const hideNotificationMock = mock((): void => undefined)
mock.module(
  "@mantine/notifications",
  (): MockComponent => ({
    hideNotification: hideNotificationMock,
    showNotification: showNotificationMock
  })
)

let isTouch = false
mock.module(
  "@mantine/hooks",
  async (): Promise<MockComponent> => ({
    ...(await import("@mantine/hooks")),
    useMediaQuery: (): boolean => isTouch
  })
)

const theme = createTheme({
  components: {
    Modal: Modal.extend({
      defaultProps: {
        transitionProps: {
          duration: 0
        }
      }
    })
  }
})

let setSelectedSubstance: ReturnType<typeof mock>

let substance1: Substance
let substance2: Substance

let user: UserEvent

const renderSubstances = (overrides: Partial<SharedProps> = {}): RenderResult => {
  const props = {
    allSubstances: [substance1, substance2],
    isHome: true,
    selectedSubstance: substance1,
    setSelectedSubstance,
    substances: [toDisplay(substance1), toDisplay(substance2)],
    user: fake.internet.jwt(),
    ...overrides
  }

  return render(
    <SWRConfig value={{ provider: (): Cache => new Map() }}>
      <MantineProvider theme={theme}>
        <Substances {...props} />
      </MantineProvider>
    </SWRConfig>
  )
}

const getNameInput = (): HTMLElement => screen.getByPlaceholderText("Enter substance name…")

const confirmRemove = async (): Promise<void> => {
  await user.click(screen.getByRole("button", { name: "Remove" }))
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }))
}

const RE_RENAME = /to rename/v

beforeEach((): void => {
  user = userEvent.setup()

  isTouch = false

  setSelectedSubstance = mock((): void => undefined)

  substance1 = getSubstance()
  substance2 = getSubstance()

  if (substance1.name === substance2.name) {
    substance2.name = `${substance2.name} ${fake.lorem.word()}`
  }

  substance = substance1

  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vibrateMock,
    writable: true
  })
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Substances", (): void => {
  test("displays header, segmented control, and rename", (): void => {
    renderSubstances()

    expect(screen.getByText("SUBSTANCES")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: substance1.name })).toBeChecked()
    expect(screen.getByRole("radio", { name: substance2.name })).not.toBeChecked()
    expect(screen.getByText("Double-click to rename")).toBeInTheDocument()
  })

  test("displays rename on touch device, hides when no substances", (): void => {
    isTouch = true

    const { unmount } = renderSubstances()

    expect(screen.getByText("Hold to rename")).toBeInTheDocument()

    unmount()

    renderSubstances({ allSubstances: [], selectedSubstance: defaultSubstance, substances: [] })

    expect(screen.queryByText(RE_RENAME)).toBeNull()
  })

  test("hides Add, Remove, and rename controls when not on Home", (): void => {
    renderSubstances({ isHome: false })

    expect(screen.queryByRole("button", { name: "Add" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull()
    expect(screen.queryByText(RE_RENAME)).toBeNull()

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    expect(screen.queryByText("Rename Substance")).toBeNull()
  })

  test("disables Add when max substances, disables Remove when no substances", (): void => {
    const substances = Array.from({ length: MAX_SUBSTANCES }, (): Substance => getSubstance())

    const { unmount } = renderSubstances({
      allSubstances: substances,
      selectedSubstance: substances[0],
      substances: substances.map((s: Substance): SubstanceDisplay => toDisplay(s))
    })

    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled()

    unmount()

    renderSubstances({ allSubstances: [], selectedSubstance: defaultSubstance, substances: [] })

    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled()
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled()
  })

  test("switches selected substance", async (): Promise<void> => {
    renderSubstances()

    await user.click(screen.getByRole("radio", { name: substance2.name }))

    expect(setSelectedSubstance).toHaveBeenCalledWith(substance2)
  })

  test("adds new substance", async (): Promise<void> => {
    substance = getSubstance()

    renderSubstances()

    await user.click(screen.getByRole("button", { name: "Add" }))

    const add = within(screen.getByRole("dialog")).getByRole("button", { name: "Add" })

    expect(add).toBeDisabled()

    const name = fake.lorem.word()

    await user.type(getNameInput(), name)

    expect(add).toBeEnabled()

    await user.click(add)

    await waitFor((): void => {
      const titleName = titleCase(name)

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(Endpoint.AddSubstance),
        expect.objectContaining({
          body: expect.stringContaining(titleName),
          method: HttpMethod.POST
        })
      )
    })

    expect(setSelectedSubstance).toHaveBeenCalledWith(validate(substance, SubstanceSchema))
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `${titleCase(name)} added.`,
        title: "Substance Added"
      })
    )
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "setDate",
        title: "Set Sober Date"
      })
    )
    expect(screen.queryByPlaceholderText("Enter substance name…")).toBeNull()
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Medium)
  })

  test("adds new substance on Enter and normalizes extra spaces", async (): Promise<void> => {
    const word1 = fake.lorem.word()
    const word2 = fake.lorem.word()
    const expected = titleCase(`${word1} ${word2}`)

    substance = getSubstance({ name: expected })

    renderSubstances()

    await user.click(screen.getByRole("button", { name: "Add" }))

    await user.type(getNameInput(), `  ${word1}   ${word2}  {Enter}`)

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(Endpoint.AddSubstance),
        expect.objectContaining({
          body: expect.stringContaining(expected),
          method: HttpMethod.POST
        })
      )
      expect(setSelectedSubstance).toHaveBeenCalledWith(validate(substance, SubstanceSchema))
    })
  })

  test("no duplicate substance name", async (): Promise<void> => {
    renderSubstances()

    await user.click(screen.getByRole("button", { name: "Add" }))

    await user.type(getNameInput(), `  ${substance1.name.toUpperCase()}  `)

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }))

    expect(await screen.findByText("Substance already added")).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  test("renames selected substance on double-click", async (): Promise<void> => {
    const name = fake.lorem.word()
    const title = titleCase(name)

    substance = getSubstance({ id: substance1.id, name: title })

    renderSubstances()

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    expect(screen.getByText("Rename Substance")).toBeInTheDocument()

    const input = getNameInput()

    expect(input).toHaveValue(substance1.name)

    await user.clear(input)

    await user.type(input, name)

    await user.click(screen.getByRole("button", { name: "Rename" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`${Endpoint.UpdateSubstance}/${substance1.id}`),
        expect.objectContaining({
          body: expect.stringContaining(title),
          method: HttpMethod.PATCH
        })
      )
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "update",
        message: `${substance1.name} renamed to ${title}.`,
        title: "Rename Substance"
      })
    )
    expect(setSelectedSubstance).toHaveBeenCalledWith(validate(substance, SubstanceSchema))
    expect(screen.queryByText("Rename Substance")).toBeNull()
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Medium)
  })

  test("no rename to existing substance name", async (): Promise<void> => {
    renderSubstances()

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    const input = getNameInput()

    await user.clear(input)

    await user.type(input, substance2.name.toLowerCase())

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Rename" }))

    expect(await screen.findByText("Substance already added")).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })

  test("removes selected substance", async (): Promise<void> => {
    renderSubstances()

    await user.click(screen.getByRole("button", { name: "Remove" }))

    const dialog = screen.getByRole("dialog")

    expect(within(dialog).getByText("Remove Substance")).toBeInTheDocument()

    await user.click(within(dialog).getByRole("button", { name: "Remove" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`${Endpoint.DeleteSubstance}/${substance1.id}`),
        expect.objectContaining({
          method: HttpMethod.DELETE
        })
      )
      expect(hideNotificationMock).toHaveBeenCalledWith("update")
      expect(hideNotificationMock).toHaveBeenCalledWith("setDate")
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "update",
          message: `${substance1.name} removed.`,
          title: "Remove Substance"
        })
      )
    })
    expect(setSelectedSubstance).toHaveBeenCalledWith(substance2)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith([Pattern.Long, Pattern.Medium, Pattern.Long])
  })

  test("falls back to defaultSubstance when last substance removed", async (): Promise<void> => {
    renderSubstances({
      allSubstances: [substance1],
      selectedSubstance: substance1,
      substances: [toDisplay(substance1)]
    })

    await confirmRemove()

    await waitFor((): void => {
      expect(setSelectedSubstance).toHaveBeenCalledWith(defaultSubstance)
    })
  })

  test("cancels remove modal without deleting", async (): Promise<void> => {
    renderSubstances()

    await user.click(screen.getByRole("button", { name: "Remove" }))

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }))

    expect(screen.queryByRole("dialog")).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  test("closes rename modal when name is unchanged", async (): Promise<void> => {
    renderSubstances()

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    await user.click(screen.getByRole("button", { name: "Rename" }))

    expect(fetch).not.toHaveBeenCalled()
    expect(screen.queryByText("Rename Substance")).toBeNull()
  })

  test("shows error notification when remove fails", async (): Promise<void> => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: HttpStatus.NOT_FOUND }))

    renderSubstances()

    await confirmRemove()

    await waitFor((): void => {
      expect(showNotificationMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Remove Failed"
        })
      )
    })

    expect(setSelectedSubstance).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
  })

  test("shows error notifications when API requests fail", async (): Promise<void> => {
    renderSubstances()

    fetchMock.mockResolvedValueOnce(new Response(null, { status: HttpStatus.INTERNAL_SERVER_ERROR }))

    await user.click(screen.getByRole("button", { name: "Add" }))

    await user.type(getNameInput(), `${fake.lorem.word()}{Enter}`)

    await waitFor((): void => {
      expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Add Substance Failed" }))
    })

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }))

    fetchMock.mockResolvedValueOnce(new Response(null, { status: HttpStatus.INTERNAL_SERVER_ERROR }))

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    const input = getNameInput()

    await user.clear(input)

    await user.type(input, `${fake.lorem.word()}{Enter}`)

    await waitFor((): void => {
      expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Rename Substance Failed" }))
    })

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }))
  })

  test("does not add substance when user is null", async (): Promise<void> => {
    renderSubstances({ user: null })

    await user.click(screen.getByRole("button", { name: "Add" }))

    await user.type(getNameInput(), `${fake.lorem.word()}{Enter}`)

    expect(fetch).not.toHaveBeenCalled()
    expect(setSelectedSubstance).not.toHaveBeenCalled()
  })

  test("ignores rename and remove when user is null or substance id is invalid", async (): Promise<void> => {
    const { unmount } = renderSubstances({ user: null })

    // doRename returns early when user is null
    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    const input = getNameInput()

    await user.clear(input)

    await user.type(input, `${fake.lorem.word()}{Enter}`)

    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }))

    // handleRemove returns early when user is null
    await confirmRemove()

    expect(fetch).not.toHaveBeenCalled()

    unmount()

    // handleRemove returns early when selectedSubstance has no valid id
    renderSubstances({
      allSubstances: [defaultSubstance],
      selectedSubstance: defaultSubstance,
      substances: []
    })

    await confirmRemove()

    expect(fetch).not.toHaveBeenCalled()
  })

  test("ignores rename when selectedSubstance has empty name", (): void => {
    renderSubstances({
      allSubstances: [substance1],
      selectedSubstance: { ...substance1, name: EMPTY },
      substances: [toDisplay(substance1)]
    })

    fireEvent.doubleClick(screen.getByRole("radio", { name: substance1.name }))

    expect(screen.queryByText("Rename Substance")).toBeNull()
  })

  test("renames selected substance on long press and vibrates", async (): Promise<void> => {
    isTouch = true

    renderSubstances()

    const radio = screen.getByRole("radio", { name: substance1.name })

    fireEvent.touchStart(radio)

    await waitFor((): void => {
      expect(screen.getByText("Rename Substance")).toBeInTheDocument()
    })

    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Short)
  })
})
