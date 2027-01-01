// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, spyOn, test } from "bun:test"

import { act, type JSX } from "react"

import { Avatar, createTheme, MantineProvider, Modal } from "@mantine/core"

import { type Nullable, type Optional } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { type UserEvent, userEvent } from "@testing-library/user-event"
import { default as dayjs } from "dayjs"
import { match, P } from "ts-pattern"

import { version as pkgVersion } from "../../package.json" with { type: "json" }
import { Endpoint, HttpMethod } from "../../src/constants/endpoints.ts"
import {
  AUTH_SCHEME,
  DATETIME_FORMAT,
  EMPTY,
  MAX_LEN_EMAIL,
  MAX_LEN_STR,
  MIN_LEN_STR,
  OTP_LEN
} from "../../src/constants/shared.ts"
import { AvatarType, CHANGELOG_KEY, Page, Pattern, SWR_CACHE_KEY, USER_KEY } from "../../src/constants/ui.ts"
import { type UserAvatarProps } from "../../src/types/shared.ts"
import { type ModalProps } from "../../src/types/ui.ts"
import { type DisplayActions } from "../../src/utils/displayStore.ts"
import { handleError } from "../../src/utils/errors.ts"
import { type Substance, SubstanceSchema, type User, validate } from "../../src/utils/schemas.ts"
import { getStartDate } from "../../src/utils/substances.ts"
import { getSubstance, getSubstanceStartingAt } from "./utils/helpers.ts"

const vibrateMock = mock((): boolean => true)

const version = fake.system.semver()

const getError = (msg?: string): Error => new Error(msg ?? fake.lorem.sentence())

const substance = validate(getSubstance(), SubstanceSchema)
if (!substance) {
  throw getError("Invalid test substance")
}
let substances: Substance[] = [substance]

let token: string

let userProfile: User

const origin: string = location.origin === "null" ? "http://localhost" : location.origin
const fetchMock = mock(async (endpoint: string | URL | Request): Promise<Response> => {
  if (typeof endpoint !== "string") {
    throw getError("Expected fetch endpoint to be a string")
  }

  await Promise.resolve()

  return match<string, Response>(new URL(endpoint, origin).pathname)
    .with(P.string.endsWith(Endpoint.Version), () => Response.json(version))
    .with(P.string.endsWith(Endpoint.Login), P.string.endsWith(Endpoint.Register), () =>
      Response.json({ access_token: token, token_type: AUTH_SCHEME })
    )
    .with(P.string.endsWith(Endpoint.User), () => Response.json(userProfile))
    .with(P.string.endsWith(Endpoint.Forgot), P.string.endsWith(Endpoint.Reset), () => new Response())
    .with(P.string.endsWith(Endpoint.Evict), () => new Response())
    .with(P.string.endsWith(Endpoint.Substances), () => Response.json(substances))
    .otherwise((s: string): never => {
      throw getError(`Invalid API call: ${s}`)
    })
})
globalThis.fetch = Object.assign(fetchMock, {
  preconnect: fetch.preconnect
})

type MockComponent = Record<string, unknown>

const fireMock = mock((): void => undefined)
const confettiPreset = { id: "confetti" }
const balloonPreset = { id: "balloon" }
const fireworkPreset = { id: "firework" }

mock.module(
  "react-rewards",
  (): MockComponent => ({
    balloon: balloonPreset,
    confetti: confettiPreset,
    fire: fireMock,
    firework: fireworkPreset
  })
)

const showNotificationMock = mock((): void => undefined)
mock.module(
  "@mantine/notifications",
  (): MockComponent => ({
    showNotification: showNotificationMock
  })
)

let hasFetchedVersion = false

let versionData = `v${version}`

const cacheMock = new Map<string, unknown>()
const updateCacheMock = mock().mockResolvedValue(undefined)
mock.module(
  "swr",
  (): MockComponent => ({
    unstable_serialize: (key: unknown): string => JSON.stringify([key]),
    useSWRConfig: (): { cache: typeof cacheMock; mutate: typeof updateCacheMock } => ({
      cache: cacheMock,
      mutate: updateCacheMock
    })
  })
)

type Token = Readonly<[string, string]>

type SwrFetcher = (key: Token) => Promise<unknown>

mock.module(
  "swr/immutable",
  (): MockComponent => ({
    default: mock((key: unknown, fetcher?: SwrFetcher, options?: { onSuccess?: (data: Substance[]) => void }) => {
      if (key === Endpoint.Version) {
        if (!hasFetchedVersion) {
          hasFetchedVersion = true

          fetcher?.([Endpoint.Version, EMPTY])
            .then((res: unknown): void => {
              if (typeof res === "string") {
                versionData = res
              }
            })
            .catch(handleError)
        }

        return {
          data: versionData,
          isLoading: false,
          isValidating: false,
          mutate: mock()
        }
      }

      if (Array.isArray(key) && key.length === 2 && typeof key[0] === "string" && typeof key[1] === "string") {
        const tupleKey: Token = [key[0], key[1]]

        if (tupleKey[0] === Endpoint.User) {
          return {
            data: userProfile,
            isLoading: false,
            isValidating: false,
            mutate: mock()
          }
        }

        if (tupleKey[0] === Endpoint.Substances) {
          options?.onSuccess?.(substances)

          return {
            data: substances,
            isLoading: false,
            isValidating: false,
            mutate: mock()
          }
        }
      }

      return {
        data: undefined,
        isLoading: false,
        isValidating: false,
        mutate: mock()
      }
    })
  })
)

const setSelectedSubstance = mock((): void => undefined)
const setDisplay = mock((): void => undefined)
const getSelectedSubstance = mock((): Substance => substance)
mock.module(
  "../../src/utils/displayStore.ts",
  (): MockComponent => ({
    useDisplayStoreActions: (): DisplayActions => ({
      getSelectedSubstance,
      setDisplay,
      setSelectedSubstance
    }),
    useSelectedSubstance: (): Substance => substance
  })
)

const Logo = (): JSX.Element => <div data-testid="logo" />
mock.module(
  "../../src/components/Logo.tsx",
  (): MockComponent => ({
    Logo
  })
)

const Banner = (): JSX.Element => <div data-testid="banner" />
mock.module(
  "../../src/components/Banner.tsx",
  (): MockComponent => ({
    Banner
  })
)

const Substances = (): JSX.Element => <div data-testid="substances" />
mock.module(
  "../../src/components/Substances.tsx",
  (): MockComponent => ({
    Substances
  })
)

const Home = (): JSX.Element => <div data-testid={Page.Home} />
mock.module(
  "../../src/pages/Home.tsx",
  (): MockComponent => ({
    Home
  })
)

const Stats = (): JSX.Element => <div data-testid={Page.Stats} />
mock.module(
  "../../src/pages/Stats.tsx",
  (): MockComponent => ({
    Stats
  })
)

const Milestones = (): JSX.Element => <div data-testid={Page.Milestones} />
mock.module(
  "../../src/pages/Milestones.tsx",
  (): MockComponent => ({
    Milestones
  })
)

const Settings = (): JSX.Element => <div data-testid={Page.Settings} />
mock.module(
  "../../src/pages/Settings.tsx",
  (): MockComponent => ({
    Settings
  })
)

const Quote = (): JSX.Element => <div data-testid="quote" />
mock.module(
  "../../src/components/Quote.tsx",
  (): MockComponent => ({
    Quote
  })
)

const Support = ({ close, isOpened }: ModalProps): Nullable<JSX.Element> =>
  isOpened ? (
    <div data-testid="support">
      <button onClick={close} type="button">
        Close Support
      </button>
    </div>
  ) : null
mock.module("../../src/components/Support.tsx", (): MockComponent => ({ Support }))

const UserAvatar = ({ name, onClick }: UserAvatarProps): JSX.Element => (
  <Avatar alt={name} onClick={onClick} src="data:image/svg+xml," />
)
mock.module("../../src/components/UserAvatar.tsx", (): MockComponent => ({ UserAvatar }))

const Craving = ({ close, isOpened }: ModalProps): Nullable<JSX.Element> =>
  isOpened ? (
    <div data-testid="craving">
      <button onClick={close} type="button">
        Close Craving
      </button>
    </div>
  ) : null
mock.module("../../src/components/Craving.tsx", (): MockComponent => ({ Craving }))

const Changelog = ({ isOpened, onClose }: { isOpened: boolean; onClose: () => void }): Nullable<JSX.Element> =>
  isOpened ? (
    <div data-testid="changelog">
      <button onClick={onClose} type="button">
        Close Changelog
      </button>
    </div>
  ) : null
mock.module("../../src/components/Changelog.tsx", (): MockComponent => ({ Changelog }))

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

const { App }: { App: () => JSX.Element } = await import("../../src/App.tsx") // set up fetch/mocks first

const makePassword = (): string => `${fake.internet.password({ length: 12 })}A1!`

const RE_PASSWORD = /Password must be at least/v

const getLetter = (num: number = 1): string => fake.string.alpha(num)

const renderApp = (): ReturnType<typeof render> =>
  render(
    <MantineProvider theme={theme}>
      <App />
    </MantineProvider>
  )

const getFirstPinInput = (): HTMLElement => {
  const [firstPinInput] = document.querySelectorAll("input[inputmode='numeric']")

  if (!(firstPinInput instanceof HTMLElement)) {
    throw getError("Expected first PinInput element")
  }

  return firstPinInput
}

const mountApp = async (): Promise<ReturnType<typeof render>> => {
  let rendered: Optional<ReturnType<typeof render>>

  await act(async (): Promise<void> => {
    rendered = renderApp()

    await Promise.resolve()
  })

  if (!rendered) {
    throw getError("Expected rendered app")
  }

  return rendered
}

beforeEach(async (): Promise<void> => {
  localStorage.clear()
  localStorage.setItem(CHANGELOG_KEY, pkgVersion)

  globalThis.history.replaceState(null, EMPTY, "/")

  token = fake.internet.jwt()

  userProfile = {
    avatarSeed: null,
    avatarType: AvatarType.Glass,
    email: fake.internet.email(),
    name: fake.person.firstName(),
    seen: dayjs(fake.date.recent()).utc().format(),
    user: token
  }

  hasFetchedVersion = false
  substances = [substance]
  versionData = `v${version}`

  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vibrateMock,
    writable: true
  })

  Object.defineProperty(navigator, "onLine", {
    configurable: true,
    value: true,
    writable: true
  })

  await mountApp()
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("App", (): void => {
  test("displays API version", async (): Promise<void> => {
    expect(fetch).toHaveBeenNthCalledWith(1, expect.stringContaining(Endpoint.Version), expect.anything())

    const v = await screen.findByText(version, { exact: false })

    expect(v).toBeInTheDocument()
  })

  test("displays logo", (): void => {
    expect(screen.getByTestId("logo")).toBeInTheDocument()
  })

  test("substances not displayed and shows Not Logged In", (): void => {
    expect(screen.queryByTestId("banner")).toBeNull()
    expect(screen.queryByTestId("substances")).toBeNull()
    expect(screen.getByText("Not Logged In")).toBeInTheDocument()
    expect(screen.queryByTestId("quote")).toBeNull()
  })

  test("pages not displayed in nav when logged out", (): void => {
    expect(screen.getByTestId("nav-home")).toBeVisible()
    expect(screen.queryByTestId("nav-stats")).toBeNull()
    expect(screen.queryByTestId("nav-milestones")).toBeNull()
    expect(screen.queryByTestId("nav-settings")).toBeNull()
  })

  const openLogin = async (user?: UserEvent): Promise<UserEvent> => {
    const u = user ?? userEvent.setup()

    await u.click(screen.getByTestId("login"))

    return u
  }

  const fillCredentials = async (
    user: UserEvent,
    email = userProfile.email,
    password = makePassword()
  ): Promise<void> => {
    await user.type(screen.getByPlaceholderText("Enter email…"), email)

    await user.type(screen.getByPlaceholderText("Enter password…"), password)
  }

  const doLogin = async (user?: UserEvent): Promise<UserEvent> => {
    const u = await openLogin(user)

    await fillCredentials(u)

    await u.click(screen.getByRole("button", { name: "Log In" }))

    return u
  }

  test("opens login modal and disables submit until valid email and password entered", async (): Promise<void> => {
    const user = await openLogin()

    expect(screen.getByPlaceholderText("Enter email…")).toBeInTheDocument()
    expect(screen.getByPlaceholderText("Enter password…")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Log In" })).toBeDisabled()

    await fillCredentials(user)

    expect(screen.getByRole("button", { name: "Log In" })).toBeEnabled()
  })

  test("validates leading and trailing spaces in login fields", async (): Promise<void> => {
    const user = await openLogin()

    await user.type(screen.getByPlaceholderText("Enter email…"), ` ${userProfile.email} `)

    expect(screen.getByText("Email cannot start or end with spaces")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Log In" })).toBeDisabled()
  })

  test("logs in, seeds SWR cache, and shows welcome notification", async (): Promise<void> => {
    await doLogin()

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBe(token)
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(Endpoint.Login),
      expect.objectContaining({ method: HttpMethod.POST })
    )
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(Endpoint.User), expect.anything())
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining(Endpoint.Substances), expect.anything())
    expect(updateCacheMock).toHaveBeenCalledWith([Endpoint.User, token], userProfile, { revalidate: false })
    expect(updateCacheMock).toHaveBeenCalledWith([Endpoint.Substances, token], substances, { revalidate: false })
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: `Welcome back, ${userProfile.name}!`,
        title: "Logged In"
      })
    )
    expect(screen.queryByPlaceholderText("Enter email…")).toBeNull()
  })

  test("logs in when Enter key is pressed", async (): Promise<void> => {
    const user = await openLogin()

    await user.type(screen.getByPlaceholderText("Enter email…"), userProfile.email)

    await user.type(screen.getByPlaceholderText("Enter password…"), `${makePassword()}{Enter}`)

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBe(token)
    })

    expect(screen.queryByPlaceholderText("Enter email…")).toBeNull()
  })

  test("registers new account and seeds cache without extra user fetch", async (): Promise<void> => {
    const user = await openLogin()

    await user.click(screen.getByRole("button", { name: "Register" }))

    const nameInput = screen.getByPlaceholderText("Enter name…")

    expect(nameInput).toBeInTheDocument()

    await user.type(nameInput, userProfile.name)

    await fillCredentials(user)

    await user.click(screen.getByRole("button", { name: "Register" }))

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBe(token)
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(Endpoint.Register),
      expect.objectContaining({ method: HttpMethod.POST })
    )
    expect(updateCacheMock).toHaveBeenCalledWith(
      [Endpoint.User, token],
      {
        avatarSeed: null,
        avatarType: AvatarType.Glass,
        email: userProfile.email,
        name: userProfile.name,
        seen: expect.any(String),
        user: token
      },
      { revalidate: false }
    )
    expect(updateCacheMock).toHaveBeenCalledWith([Endpoint.Substances, token], [], { revalidate: false })
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: `Welcome, ${userProfile.name}!`,
        title: "Account Created"
      })
    )
  })

  test("handles forgot password and password reset flows", async (): Promise<void> => {
    const user = await openLogin()

    await user.click(screen.getByRole("button", { name: "Forgot Password?" }))

    await user.type(screen.getByPlaceholderText("Enter email…"), userProfile.email)

    await user.click(screen.getByRole("button", { name: "Send Code" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(Endpoint.Forgot),
        expect.objectContaining({ method: HttpMethod.POST })
      )
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: `Code sent to ${userProfile.email}.`,
        title: "Verification Code Sent"
      })
    )
    expect(screen.getByPlaceholderText("Enter email…")).toBeDisabled()

    const code = fake.string.numeric(OTP_LEN)

    const firstPinInput = getFirstPinInput()

    await user.type(firstPinInput, code)

    await user.type(screen.getByPlaceholderText("Enter new password…"), makePassword())

    await user.click(screen.getByRole("button", { name: "Reset Password" }))

    await waitFor((): void => {
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(Endpoint.Reset),
        expect.objectContaining({ method: HttpMethod.POST })
      )
    })

    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Password updated. You can now log in.",
        title: "Password Reset"
      })
    )
  })

  test("shows nav pages and home when user logged in", async (): Promise<void> => {
    await doLogin()

    expect(screen.getByTestId("nav-home")).toBeVisible()
    expect(screen.getByTestId("nav-stats")).toBeVisible()
    expect(screen.getByTestId("nav-milestones")).toBeVisible()
    expect(screen.getByTestId("nav-settings")).toBeVisible()
    expect(screen.getByTestId("banner")).toBeInTheDocument()
    expect(screen.queryByTestId("substances")).toBeNull()
    expect(await screen.findByTestId(Page.Home)).toBeInTheDocument()
    expect(screen.getByTestId("quote")).toBeInTheDocument()
  })

  const logInAndClick = async (element: string, user?: UserEvent): Promise<void> => {
    const u = await doLogin(user)

    await u.click(screen.getByTestId(element))
  }

  test("displays Stats, Milestones, Settings, and Home", async (): Promise<void> => {
    const user = userEvent.setup()

    await logInAndClick("nav-stats", user)

    expect(globalThis.location.hash).toBe(`#${Page.Stats}`)

    await user.click(screen.getByTestId("nav-milestones"))

    expect(globalThis.location.hash).toBe(`#${Page.Milestones}`)

    await user.click(screen.getByTestId("nav-settings"))

    expect(globalThis.location.hash).toBe(`#${Page.Settings}`)

    await user.click(screen.getByTestId("nav-home"))

    expect(globalThis.location.hash).toBe("")
    expect(screen.queryByTestId(Page.Settings)).toBeNull()
    expect(await screen.findByTestId(Page.Home)).toBeInTheDocument()
  })

  test("cancels log out", async (): Promise<void> => {
    const user = await doLogin()

    await user.click(screen.getByAltText(userProfile.name))

    expect(screen.getByRole("button", { name: "Log Out" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Cancel" }))

    expect(screen.queryByRole("button", { name: "Log Out" })).toBeNull()
    expect(localStorage.getItem(USER_KEY)).toBe(token)
  })

  test("logs out, clears SWR cache, and shows salutation", async (): Promise<void> => {
    const user = await doLogin()

    await user.click(screen.getByAltText(userProfile.name))

    await user.click(screen.getByRole("button", { name: "Log Out" }))

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBeNull()
    })

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(Endpoint.Evict),
      expect.objectContaining({ method: HttpMethod.DELETE })
    )
    expect(updateCacheMock).toHaveBeenCalledWith(expect.any(Function), undefined, { revalidate: false })
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        message: `You are now logged out, ${userProfile.name}.`,
        title: "Logged Out"
      })
    )
    expect(screen.getByText("Not Logged In")).toBeInTheDocument()
    expect(screen.queryByTestId("banner")).toBeNull()
  })

  test("closes login on escape and resets fields on reopen", async (): Promise<void> => {
    const user = await openLogin()

    await fillCredentials(user)

    await user.keyboard("{Escape}")

    expect(screen.queryByPlaceholderText("Enter email…")).toBeNull()
    expect(localStorage.getItem(USER_KEY)).toBeNull()

    await openLogin(user)

    expect(screen.getByPlaceholderText("Enter email…")).toHaveValue("")
    expect(screen.getByPlaceholderText("Enter password…")).toHaveValue("")
  })

  test("displays empty substances state", async (): Promise<void> => {
    substances = []

    await doLogin()

    expect(screen.getByTestId("substances")).toBeInTheDocument()
    expect(screen.getByText("No Substances Found")).toBeInTheDocument()
    expect(screen.getByText("Please add a substance to continue.")).toBeInTheDocument()
    expect(screen.getByTestId("nav-home")).toBeVisible()
    expect(screen.getByTestId("nav-settings")).toBeVisible()
    expect(screen.queryByTestId("nav-stats")).toBeNull()
    expect(screen.queryByTestId("nav-milestones")).toBeNull()
  })

  test("clears invalid user from localStorage", async (): Promise<void> => {
    localStorage.setItem(USER_KEY, "   ")

    await mountApp()

    expect(localStorage.getItem(USER_KEY)).toBeNull()
    expect(screen.getAllByText("Not Logged In").length).toBeGreaterThan(0)
  })

  test("shows error notification and keeps modal open when login fails", async (): Promise<void> => {
    const fetchSpy = spyOn(await import("../../src/services/fetchClient.ts"), "fetchClient").mockResolvedValueOnce(null)

    await doLogin()

    expect(localStorage.getItem(USER_KEY)).toBeNull()
    expect(screen.getByPlaceholderText("Enter email…")).toBeInTheDocument()
    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Login Failed" }))

    fetchSpy.mockRestore()
  })

  test("keeps user logged in when logout fails", async (): Promise<void> => {
    const user = await doLogin()

    await user.click(screen.getByAltText(userProfile.name))

    const fetchSpy = spyOn(await import("../../src/services/fetchClient.ts"), "fetchClient").mockRejectedValueOnce(
      getError()
    )

    await user.click(screen.getByRole("button", { name: "Log Out" }))

    expect(localStorage.getItem(USER_KEY)).toBe(token)
    expect(screen.queryByText("Not Logged In")).toBeNull()

    fetchSpy.mockRestore()
  })

  test("displays N/A when version fetch fails", async (): Promise<void> => {
    const fetchSpy = spyOn(await import("../../src/services/fetchClient.ts"), "fetchClient").mockRejectedValueOnce(
      getError()
    )

    hasFetchedVersion = false

    const { rerender } = renderApp()

    await act(async (): Promise<void> => {
      await Promise.resolve()
    })

    rerender(
      <MantineProvider theme={theme}>
        <App />
      </MantineProvider>
    )

    expect(await screen.findByText("N/A", { exact: false })).toBeInTheDocument()

    fetchSpy.mockRestore()
  })

  test("updates display stats on interval tick when logged in", async (): Promise<void> => {
    await doLogin()

    await waitFor((): void => {
      expect(setDisplay).toHaveBeenCalledWith(getStartDate(substance))
    })
  })

  test("validates name, password, and Back to Login navigation", async (): Promise<void> => {
    const user = await openLogin()

    const emailInput = screen.getByPlaceholderText("Enter email…")

    await user.type(emailInput, getLetter())

    await user.clear(emailInput)

    expect(screen.getByText("Email cannot be empty")).toBeInTheDocument()

    await user.type(emailInput, fake.lorem.word())

    expect(screen.getByText("Invalid email")).toBeInTheDocument()

    const passInput = screen.getByPlaceholderText("Enter password…")

    await user.type(passInput, fake.string.alphanumeric(MIN_LEN_STR - 1))

    expect(screen.getByText(RE_PASSWORD)).toBeInTheDocument()

    await user.clear(passInput)

    await user.type(passInput, ` ${makePassword()} `)

    expect(screen.getByText("Password cannot start or end with spaces")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Register" }))

    const nameInput = screen.getByPlaceholderText("Enter name…")

    await user.type(nameInput, getLetter())

    await user.clear(nameInput)

    expect(screen.getByText("Name cannot be empty")).toBeInTheDocument()

    await user.type(nameInput, ` ${fake.person.firstName()} `)

    expect(screen.getByText("Name cannot start or end with spaces")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Back to Login" }))

    expect(screen.queryByPlaceholderText("Enter name…")).toBeNull()
  })

  test("shows error notifications when register, forgot, or reset fail", async (): Promise<void> => {
    const fetchClientMod = await import("../../src/services/fetchClient.ts")

    const user = await openLogin()

    await user.click(screen.getByRole("button", { name: "Register" }))

    await user.type(screen.getByPlaceholderText("Enter name…"), userProfile.name)

    await fillCredentials(user)

    const registerSpy = spyOn(fetchClientMod, "fetchClient").mockResolvedValueOnce(null)

    await user.click(screen.getByRole("button", { name: "Register" }))

    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Registration Failed" }))

    registerSpy.mockRestore()

    await user.click(screen.getByRole("button", { name: "Back to Login" }))

    await user.click(screen.getByRole("button", { name: "Forgot Password?" }))

    const forgotSpy = spyOn(fetchClientMod, "fetchClient").mockResolvedValueOnce(null)

    await user.click(screen.getByRole("button", { name: "Send Code" }))

    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Request Failed" }))

    forgotSpy.mockRestore()

    await user.click(screen.getByRole("button", { name: "Send Code" }))

    const firstPinInput = getFirstPinInput()

    await user.type(firstPinInput, fake.string.numeric(OTP_LEN))

    await user.type(screen.getByPlaceholderText("Enter new password…"), makePassword())

    const resetSpy = spyOn(fetchClientMod, "fetchClient").mockResolvedValueOnce(null)

    await user.click(screen.getByRole("button", { name: "Reset Password" }))

    expect(showNotificationMock).toHaveBeenCalledWith(expect.objectContaining({ title: "Reset Failed" }))

    resetSpy.mockRestore()
  })

  test("logs out when token was restored from localStorage on reload", async (): Promise<void> => {
    localStorage.setItem(USER_KEY, token)

    await mountApp()

    const user = userEvent.setup()

    const [avatar] = screen.getAllByAltText(userProfile.name)

    if (!avatar) {
      throw getError("Expected user avatar")
    }

    await user.click(avatar)

    await user.click(screen.getByRole("button", { name: "Log Out" }))

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBeNull()
    })
  })

  test("triggers celebration and notification when milestones are reached since last visit", async (): Promise<void> => {
    const TWENTY_FIVE = 25
    const startDate = dayjs().subtract(TWENTY_FIVE, "hours").utc().format(DATETIME_FORMAT)

    const subB = validate(getSubstanceStartingAt(startDate, { name: `${fake.lorem.word()}1` }), SubstanceSchema)
    const subA = validate(getSubstanceStartingAt(startDate, { name: `${fake.lorem.word()}2` }), SubstanceSchema)

    if (!(subA && subB)) {
      throw getError("Invalid test substances")
    }

    substances = [subB, subA]

    const TWO = 2
    userProfile = {
      ...userProfile,
      seen: dayjs().subtract(TWO, "hours").utc().format()
    }

    await doLogin()

    const THREE = 3

    await waitFor((): void => {
      expect(fireMock).toHaveBeenCalledTimes(THREE)
    })

    expect(fireMock).toHaveBeenNthCalledWith(1, confettiPreset, expect.anything())
    expect(fireMock).toHaveBeenNthCalledWith(2, balloonPreset, expect.anything())
    expect(fireMock).toHaveBeenNthCalledWith(THREE, fireworkPreset, expect.anything())
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith([Pattern.Short, Pattern.Long, Pattern.Medium])
    expect(showNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Milestone Reached"
      })
    )
  })

  test("opens and closes support modal when logged out and logged in", async (): Promise<void> => {
    const user = userEvent.setup()

    expect(screen.queryByTestId("support")).toBeNull()

    const [desktopSupportBtn] = screen.getAllByRole("button", { name: "Get Support" })

    if (!desktopSupportBtn) {
      throw getError("Expected Get Support button")
    }

    await user.click(desktopSupportBtn)

    expect(screen.getByTestId("support")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close Support" }))

    expect(screen.queryByTestId("support")).toBeNull()

    await doLogin(user)

    const [loggedInSupportBtn] = screen.getAllByRole("button", { name: "Get Support" })

    if (!loggedInSupportBtn) {
      throw getError("Expected Get Support button when logged in")
    }

    await user.click(loggedInSupportBtn)

    expect(screen.getByTestId("support")).toBeInTheDocument()
  })

  test("opens and closes craving modal", async (): Promise<void> => {
    const user = userEvent.setup()

    expect(screen.queryByTestId("craving")).toBeNull()

    const [desktopCravingBtn] = screen.getAllByRole("button", { name: "Craving" })

    if (!desktopCravingBtn) {
      throw getError("Expected Craving button")
    }

    await user.click(desktopCravingBtn)

    expect(await screen.findByTestId("craving")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close Craving" }))

    expect(screen.queryByTestId("craving")).toBeNull()
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith([Pattern.Short, Pattern.Long, Pattern.Short])
  })

  test("validates max length rules on auth inputs", async (): Promise<void> => {
    const user = await openLogin()

    await user.click(screen.getByRole("button", { name: "Register" }))

    const nameInput = screen.getByPlaceholderText("Enter name…")

    const emailInput = screen.getByPlaceholderText("Enter email…")

    const passInput = screen.getByPlaceholderText("Enter password…")

    fireEvent.change(nameInput, { target: { value: getLetter(MAX_LEN_STR + 1) } })

    expect(await screen.findByText(`Name must be less than ${MAX_LEN_STR + 1} characters`)).toBeInTheDocument()

    fireEvent.change(emailInput, {
      target: { value: `${getLetter(MAX_LEN_EMAIL)}@${fake.internet.domainName()}` }
    })

    expect(await screen.findByText(`Email must be less than ${MAX_LEN_EMAIL + 1} characters`)).toBeInTheDocument()

    fireEvent.change(passInput, { target: { value: getLetter(MAX_LEN_STR + 1) } })

    expect(await screen.findByText(`Password must be less than ${MAX_LEN_STR + 1} characters`)).toBeInTheDocument()
  })

  test("logs user out automatically if fetchUser returns null", async (): Promise<void> => {
    const fetchClientMod = await import("../../src/services/fetchClient.ts")

    const loginThenNullUserSpy = spyOn(fetchClientMod, "fetchClient")
      .mockResolvedValueOnce({ access_token: token, token_type: AUTH_SCHEME })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([])

    await doLogin()

    await waitFor((): void => {
      expect(updateCacheMock).toHaveBeenCalledWith(expect.any(Function), undefined, { revalidate: false })
    })

    loginThenNullUserSpy.mockRestore()
  })

  test("skips updating selected substance when SWR onSuccess returns unchanged substance", async (): Promise<void> => {
    getSelectedSubstance.mockReturnValue(substance)

    await doLogin()

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBe(token)
    })

    expect(setSelectedSubstance).toHaveBeenCalledWith(substance)
  })

  test("resets selected substance to default when SWR onSuccess returns empty list", async (): Promise<void> => {
    substances = []

    await doLogin()

    await waitFor((): void => {
      expect(localStorage.getItem(USER_KEY)).toBe(token)
    })

    expect(setSelectedSubstance).toHaveBeenCalledWith(expect.objectContaining({ name: EMPTY }))
  })

  test("handles unexpected network errors during login", async (): Promise<void> => {
    const fetchClientMod = await import("../../src/services/fetchClient.ts")

    const errorSpy = spyOn(fetchClientMod, "fetchClient").mockRejectedValueOnce(getError())

    await doLogin()

    await waitFor((): void => {
      expect(screen.getByRole("button", { name: "Log In" })).toBeEnabled()
    })

    expect(localStorage.getItem(USER_KEY)).toBeNull()

    errorSpy.mockRestore()
  })

  test("updates selected substance via SWR onSuccess when restored session substance differs", async (): Promise<void> => {
    const otherSubstance = validate({ ...substance, name: `${fake.lorem.word()}-other` }, SubstanceSchema)

    if (!otherSubstance) {
      throw getError("Invalid test substance")
    }

    getSelectedSubstance.mockReturnValueOnce(otherSubstance)

    localStorage.setItem(USER_KEY, token)

    await mountApp()

    expect(setSelectedSubstance).toHaveBeenCalledWith(substance)
  })

  test("disables Cancel and keeps modal open while login request is in flight", async (): Promise<void> => {
    const fetchClientMod = await import("../../src/services/fetchClient.ts")

    let resolveLogin: Optional<(val: unknown) => void>

    const pendingLoginSpy = spyOn(fetchClientMod, "fetchClient").mockImplementationOnce(
      async (): Promise<unknown> =>
        await new Promise((resolve) => {
          resolveLogin = resolve
        })
    )

    const user = await openLogin()

    await fillCredentials(user)

    fireEvent.click(screen.getByText("Log In"))

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled()
    expect(screen.getByPlaceholderText("Enter email…")).toBeInTheDocument()

    await act(async (): Promise<void> => {
      resolveLogin?.(null)

      await Promise.resolve()
    })

    expect(screen.getByRole("button", { name: "Log In" })).toBeEnabled()

    pendingLoginSpy.mockRestore()
  })

  test("syncs active page with URL hash and responds to hashchange", async (): Promise<void> => {
    const user = await doLogin()

    await user.click(screen.getByTestId("nav-stats"))

    expect(globalThis.location.hash).toBe(`#${Page.Stats}`)
    expect(await screen.findByTestId(Page.Stats)).toBeInTheDocument()

    await act(async (): Promise<void> => {
      globalThis.location.hash = `#${Page.Settings}`

      globalThis.dispatchEvent(new HashChangeEvent("hashchange"))

      await Promise.resolve()
    })

    expect(await screen.findByTestId(Page.Settings)).toBeInTheDocument()

    await user.click(screen.getByTestId("nav-home"))

    expect(globalThis.location.hash).toBe("")
    expect(await screen.findByTestId(Page.Home)).toBeInTheDocument()
  })

  test("falls back to Home when hash targets Stats with no substances", async (): Promise<void> => {
    cleanup()

    substances = []

    localStorage.setItem(USER_KEY, token)

    globalThis.location.hash = `#${Page.Stats}`

    await mountApp()

    expect(screen.getByText("No Substances Found")).toBeInTheDocument()
  })

  test("blurs main content when logged in and document becomes hidden", async (): Promise<void> => {
    await doLogin()

    const main = document.querySelector("main")

    expect(main).not.toHaveStyle({ filter: "blur(14px)" })

    await act(async (): Promise<void> => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "hidden"
      })

      document.dispatchEvent(new Event("visibilitychange"))

      await Promise.resolve()
    })

    expect(main).toHaveStyle({ filter: "blur(14px)" })

    await act(async (): Promise<void> => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible"
      })

      document.dispatchEvent(new Event("visibilitychange"))

      await Promise.resolve()
    })

    expect(main).not.toHaveStyle({ filter: "blur(14px)" })
  })

  test("shows changelog modal once after login when version is unseen or invalid", async (): Promise<void> => {
    cleanup()

    localStorage.removeItem(CHANGELOG_KEY)

    await mountApp()

    const user = await doLogin()

    expect(await screen.findByTestId("changelog")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close Changelog" }))

    expect(screen.queryByTestId("changelog")).toBeNull()
    expect(localStorage.getItem(CHANGELOG_KEY)).toBe(pkgVersion)
  })

  test("clears invalid changelog version from localStorage and reopens modal", async (): Promise<void> => {
    cleanup()

    localStorage.setItem(USER_KEY, token)

    localStorage.setItem(CHANGELOG_KEY, "not-a-semver")

    await mountApp()

    expect(await screen.findByTestId("changelog")).toBeInTheDocument()
    expect(localStorage.getItem(CHANGELOG_KEY)).toBe(EMPTY)
  })

  test("reopens changelog modal when footer button resets seen version", async (): Promise<void> => {
    const user = await doLogin()

    expect(screen.queryByTestId("changelog")).toBeNull()

    await user.click(screen.getByText(`v${pkgVersion}`))

    expect(await screen.findByTestId("changelog")).toBeInTheDocument()
  })

  test("clears persisted SWR cache and in-memory cache on logout", async (): Promise<void> => {
    const user = await doLogin()

    localStorage.setItem(SWR_CACHE_KEY, JSON.stringify([["key", "val"]]))

    cacheMock.set("key", { data: "val" })

    await user.click(screen.getByAltText(userProfile.name))

    await user.click(screen.getByRole("button", { name: "Log Out" }))

    await waitFor((): void => {
      expect(localStorage.getItem(SWR_CACHE_KEY)).toBeNull()
    })

    expect(cacheMock.size).toBe(0)
    expect(updateCacheMock).toHaveBeenCalledWith(expect.any(Function), undefined, { revalidate: false })
  })

  test("shows offline badge and disables login/logout when offline", async (): Promise<void> => {
    const user = userEvent.setup()

    await act(async (): Promise<void> => {
      Object.defineProperty(navigator, "onLine", {
        configurable: true,
        value: false,
        writable: true
      })

      globalThis.dispatchEvent(new Event("offline"))

      await Promise.resolve()
    })

    expect(await screen.findByText("Offline")).toBeInTheDocument()

    await user.click(screen.getByTestId("login"))

    expect(screen.queryByPlaceholderText("Enter email…")).toBeNull()

    Object.defineProperty(navigator, "onLine", {
      configurable: true,
      value: true,
      writable: true
    })
  })
})
