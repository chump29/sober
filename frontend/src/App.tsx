import { type JSX, type KeyboardEvent, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react"

import {
  IconArrowLeft,
  IconChartBar,
  IconCheck,
  IconConfetti,
  IconExclamationCircle,
  IconHeartHandshake,
  IconHome,
  IconLifebuoy,
  IconLock,
  IconLogin,
  IconLogout,
  IconMail,
  IconSettings,
  IconStar,
  IconUser,
  IconUserPlus,
  IconX
} from "@tabler/icons-react"

import {
  ActionIcon,
  Anchor,
  AppShell,
  Avatar,
  Box,
  Burger,
  Button,
  Center,
  Divider,
  Group,
  Input,
  Loader,
  Modal,
  NavLink,
  Paper,
  PasswordInput,
  PinInput,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Tooltip
} from "@mantine/core"
import { useField } from "@mantine/form"
import { useDisclosure, useLocalStorage } from "@mantine/hooks"
import { showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { default as pluralize } from "@jarrodek/pluralize"
import { parse as ms } from "@lukeed/ms"
import { balloons } from "balloons-js"
import { default as confetti } from "canvas-confetti"
import { default as dayjs } from "dayjs"
import { dequal as equal } from "dequal/lite"
import { default as JSConfetti } from "js-confetti"
import { useSWRConfig } from "swr"
import { default as useSWR } from "swr/immutable"
import { titleCase } from "title-case"
import { array, safeParse } from "valibot"

import { version } from "../package.json" with { type: "json" }
import { Banner } from "./components/Banner.tsx"
import { Logo } from "./components/Logo.tsx"
import { Quote } from "./components/Quote.tsx"
import { Substances } from "./components/Substances.tsx"
import { Support } from "./components/Support.tsx"
import { UserAvatar } from "./components/UserAvatar.tsx"
import { env } from "./env.ts"
import { fetchClient } from "./services/fetchClient.ts"
import { getMilestones } from "./utils/calc.ts"
import { displayStoreActions, useSelectedSubstance } from "./utils/displayStore.ts"
import { Endpoint, HttpMethod, handleError, Mode, Page, validate } from "./utils/index.ts"
import { type IFetchClientSettings } from "./utils/interfaces/IFetchClientSettings.ts"
import { type IMilestone, type IMilestoneReached } from "./utils/interfaces/IMilestone.ts"
import { type INav } from "./utils/interfaces/INav.ts"
import { type IStatePanel } from "./utils/interfaces/IStatePanel.ts"
import { defaultSubstance, type ISubstance, SubstanceSchema } from "./utils/interfaces/ISubstance.ts"
import { type ISubstanceDisplay } from "./utils/interfaces/ISubstanceDisplay.ts"
import { type ISubstancesProps } from "./utils/interfaces/ISubstancesProps.ts"
import { getAllColors } from "./utils/palette.ts"
import {
  BooleanSchema,
  DATETIME_FORMAT_MILESTONE,
  EmailSchema,
  type IForgot,
  type ILogin,
  type IRegister,
  type IReset,
  type IUser,
  JWTSchema,
  MAX_LEN_EMAIL,
  MAX_LEN_STR,
  MIN_LEN_STR,
  NameSchema,
  OTP_LEN,
  OTPSchema,
  PassSchema,
  StringSchema,
  UserSchema
} from "./utils/schemas.ts"

const Home = lazy(() => import("./pages/Home.tsx").then((m) => ({ default: m.Home })))
const Stats = lazy(() => import("./pages/Stats.tsx").then((m) => ({ default: m.Stats })))
const Milestones = lazy(() => import("./pages/Milestones.tsx").then((m) => ({ default: m.Milestones })))
const Settings = lazy(() => import("./pages/Settings.tsx").then((m) => ({ default: m.Settings })))

const loading: JSX.Element = (
  <Paper>
    <Center>
      <Loader color="var(--accent-red)" size="sm" type="bars" />
    </Center>
  </Paper>
)

const fetchVersion = async (): Promise<string> => {
  try {
    const data = await fetchClient(
      {
        endpoint: Endpoint.Version,
        method: HttpMethod.GET
      } satisfies IFetchClientSettings,
      StringSchema
    )

    return data ? `v${data}` : "N/A"
  } catch {
    return "N/A"
  }
}

const ApiVersion = (): JSX.Element => {
  const { data } = useSWR(Endpoint.Version, fetchVersion, { suspense: true })

  return <>{data}</>
}

const navItems: readonly INav<Page>[] = [
  {
    icon: IconHome,
    label: titleCase(Page.Home),
    value: Page.Home
  },
  {
    icon: IconChartBar,
    label: titleCase(Page.Stats),
    value: Page.Stats
  },
  {
    icon: IconStar,
    label: titleCase(Page.Milestones),
    value: Page.Milestones
  },
  {
    icon: IconSettings,
    label: titleCase(Page.Settings),
    value: Page.Settings
  }
]

const INTERVAL_MS = ms("1s")

const StatePanel = ({ title, description }: IStatePanel): JSX.Element => (
  <Paper>
    <Stack>
      <Text c="var(--accent-red)" fw="bold" size="xl" ta="center">
        {title}
      </Text>
      <Text c="var(--text-muted)" size="sm" ta="center">
        {description}
      </Text>
    </Stack>
  </Paper>
)

const INVALID_USER = "__INVALID_USER__" as const

export const App = (): JSX.Element => {
  const [page, setPage] = useState<Page>(Page.Home)

  const [openedNav, { close: closeNav, toggle: toggleNav }] = useDisclosure(false)

  const [mode, setMode] = useState<Mode>(Mode.Login)

  const [loggingIn, setLoggingIn] = useState<boolean>(false)
  const [loggingOut, setLoggingOut] = useState<boolean>(false)

  // ! FOR TESTING
  const [useNew, setUseNew] = useState<boolean>(false)

  const [soberUser, setSoberUser, resetSoberUser] = useLocalStorage<Optional<string>>({
    defaultValue: undefined,
    getInitialValueInEffect: false,
    key: "soberUser",
    deserialize: (data: Optional<string>): Optional<string> => {
      if (!data) {
        return // not set
      }

      return validate(data, StringSchema) ?? INVALID_USER
    },
    serialize: (data: Optional<string>): string => (data ? (validate(data, StringSchema) ?? "") : "")
  })

  const validToken = soberUser === INVALID_USER ? undefined : soberUser

  const nameField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const n = s.trim()

      if (n.length === 0) {
        return "Name cannot be empty"
      }

      if (n.length > MAX_LEN_STR) {
        return `Name must be less than ${MAX_LEN_STR + 1} characters`
      }

      if (s !== n) {
        return "Name cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(NameSchema, s).success ? null : "Invalid name"
    }
  })

  const emailField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const e = s.trim()

      if (e.length === 0) {
        return "Email cannot be empty"
      }

      if (e.length > MAX_LEN_EMAIL) {
        return `Email must be less than ${MAX_LEN_EMAIL + 1} characters`
      }

      if (s !== e) {
        return "Email cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(EmailSchema, s).success ? null : "Invalid email"
    }
  })

  const passField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const p = s.trim()

      if (p.length < MIN_LEN_STR) {
        return `Password must be at least ${MIN_LEN_STR} characters`
      }

      if (p.length > MAX_LEN_STR) {
        return `Password must be less than ${MAX_LEN_STR + 1} characters`
      }

      if (s !== p) {
        return "Password cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(PassSchema, s).success ? null : "Invalid password"
    }
  })

  const codeField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const c = s.trim()

      if (c.length !== OTP_LEN) {
        return `Code must be ${OTP_LEN} digits`
      }

      return safeParse(OTPSchema, c).success ? null : "Invalid verification code"
    }
  })

  const isLogin = mode === Mode.Login
  const isRegister = mode === Mode.Register
  const isForgot = mode === Mode.Forgot
  const isReset = mode === Mode.Reset

  const isEmailReady = !emailField.error && emailField.getValue().trim().length > 0
  const isPassReady = !passField.error && passField.getValue().trim().length > 0
  const isNameReady = !nameField.error && nameField.getValue().trim().length > 0
  const isCodeReady = !codeField.error && codeField.getValue().trim().length === OTP_LEN

  const isSubmitDisabled =
    loggingIn ||
    (isLogin && !(isEmailReady && isPassReady)) ||
    (isRegister && !(isNameReady && isEmailReady && isPassReady)) ||
    (isForgot && !isEmailReady) ||
    (isReset && !(isEmailReady && isCodeReady && isPassReady))

  const [openedLogin, { open: openLogin, close: closeLogin }] = useDisclosure(false)
  const [openedLogout, { open: openLogout, close: closeLogout }] = useDisclosure(false)
  const [openedSupport, { open: openSupport, close: closeSupport }] = useDisclosure(false)

  const selectedSubstance = useSelectedSubstance()

  const { getSelectedSubstanceNow: getSelectedSubstance, setDisplay, setSelectedSubstance } = displayStoreActions()

  const { mutate: updateCache } = useSWRConfig()

  const resetUserAndRefresh = async (): Promise<void> => {
    if (validToken) {
      await Promise.all([
        updateCache([Endpoint.User, validToken], undefined, { revalidate: false }),
        updateCache([Endpoint.Substances, validToken], undefined, { revalidate: false })
      ])
    }

    setSelectedSubstance(defaultSubstance)

    resetSoberUser()

    setPage(Page.Home)

    if (env.DEBUG) {
      info("User logged out")
    }
  }

  const fetchUser = async ([, token]: readonly [string, string]): Promise<Nullable<IUser>> => {
    const user = await fetchClient(
      {
        endpoint: Endpoint.User,
        method: HttpMethod.GET,
        token
      } satisfies IFetchClientSettings,
      UserSchema
    )

    if (!user) {
      await resetUserAndRefresh()

      return null
    }

    if (env.DEBUG) {
      info(`User logged in: ${user.name} (${user.email})`)
    }

    return user
  }

  const { data: user } = useSWR<Nullable<IUser>>(validToken ? [Endpoint.User, validToken] : null, fetchUser)

  const fetchSubstances = async ([, token]: readonly [string, string]): Promise<ISubstance[]> => {
    const data = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        method: HttpMethod.GET,
        token
      } satisfies IFetchClientSettings,
      array(SubstanceSchema)
    )

    if (!data) {
      return []
    }

    if (env.DEBUG) {
      info(`Got ${pluralize("substance", data.length, true)} from API`)
    }

    return data
  }

  const {
    data: substances,
    isLoading,
    isValidating
  } = useSWR<ISubstance[]>(validToken ? [Endpoint.Substances, validToken] : null, fetchSubstances, {
    onSuccess: (s: ISubstance[]): void => {
      const subs = validate(s, array(SubstanceSchema))

      if (!subs || subs.length === 0) {
        setSelectedSubstance(defaultSubstance)

        return
      }

      const selectedSubstanceNow = getSelectedSubstance()

      const substance = subs.find((sub: ISubstance): boolean => sub.name === selectedSubstanceNow.name) ?? subs[0]

      if (!substance) {
        setSelectedSubstance(defaultSubstance)

        return
      }

      if (equal(substance, selectedSubstanceNow)) {
        if (env.DEBUG) {
          info("Found same substance… skipping")
        }

        return
      }

      setSelectedSubstance(substance)

      if (env.DEBUG) {
        info(`Setting substance to: ${substance.name} on ${substance.date}`)
      }
    }
  })

  const switchMode = (newMode: Mode): void => {
    if (loggingIn) {
      return
    }

    passField.reset()
    passField.validate().catch(handleError)

    codeField.reset()
    codeField.validate().catch(handleError)

    setMode(newMode)
  }

  const handleConfirm = async (): Promise<void> => {
    if (loggingIn || isSubmitDisabled) {
      return
    }

    setLoggingIn(true)

    const email = emailField.getValue().trim()

    const password = passField.getValue().trim()

    try {
      if (isLogin) {
        const data = await fetchClient(
          {
            body: { email, password } satisfies ILogin,
            endpoint: Endpoint.Login,
            method: HttpMethod.POST
          } satisfies IFetchClientSettings,
          JWTSchema
        )

        if (!data) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Invalid email or password.",
            title: "Login Failed"
          })

          return
        }

        const userKey = [Endpoint.User, data.access_token] as const
        const substancesKey = [Endpoint.Substances, data.access_token] as const
        const [loggedInUser, userSubstances] = await Promise.all([fetchUser(userKey), fetchSubstances(substancesKey)])
        await Promise.all([
          updateCache(userKey, loggedInUser, { revalidate: false }),
          updateCache(substancesKey, userSubstances, { revalidate: false })
        ])

        setSelectedSubstance(userSubstances[0] ?? defaultSubstance)

        setSoberUser(data.access_token)

        closeLogin()

        setPage(Page.Home)

        const greeting = loggedInUser ? `, ${loggedInUser.name}` : ""

        showNotification({
          color: "var(--accent-green)",
          icon: <IconLogin color="var(--text-primary)" size={20} />,
          message: `Welcome back${greeting}!`,
          title: "Logged In"
        })
      } else if (isRegister) {
        const name = nameField.getValue().trim()

        const data = await fetchClient(
          {
            body: { email, name, password } satisfies IRegister,
            endpoint: Endpoint.Register,
            method: HttpMethod.POST
          } satisfies IFetchClientSettings,
          JWTSchema
        )

        if (!data) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Could not create account.",
            title: "Registration Failed"
          })

          return
        }

        const userKey = [Endpoint.User, data.access_token] as const
        const substancesKey = [Endpoint.Substances, data.access_token] as const
        await Promise.all([
          updateCache(userKey, { email, name, seen: dayjs().utc().format(), user: data.access_token } satisfies IUser, {
            revalidate: false
          }),
          updateCache(substancesKey, [] satisfies ISubstance[], { revalidate: false })
        ])

        setSelectedSubstance(defaultSubstance)

        setSoberUser(data.access_token)

        closeLogin()

        setPage(Page.Home)

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: `Welcome, ${name}!`,
          title: "Account Created"
        })
      } else if (isForgot) {
        const ok = await fetchClient(
          {
            body: { email } satisfies IForgot,
            endpoint: Endpoint.Forgot,
            method: HttpMethod.POST
          } satisfies IFetchClientSettings,
          BooleanSchema
        )

        if (!ok) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Unable to send reset code. Please try again.",
            title: "Request Failed"
          })

          return
        }

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: `Code sent to ${email}.`,
          title: "Verification Code Sent"
        })

        switchMode(Mode.Reset)
      } else if (isReset) {
        const code = codeField.getValue().trim()

        const ok = await fetchClient(
          {
            body: { code, email, password } satisfies IReset,
            endpoint: Endpoint.Reset,
            method: HttpMethod.POST
          } satisfies IFetchClientSettings,
          BooleanSchema
        )

        if (!ok) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Invalid verification code.",
            title: "Reset Failed"
          })

          return
        }

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: "Password updated. You can now log in.",
          title: "Password Reset"
        })

        switchMode(Mode.Login)
      }
    } catch (e: unknown) {
      handleError(e)
    } finally {
      setLoggingIn(false)
    }
  }

  const handleKeyDown = async (e: KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing && !isSubmitDisabled) {
      await handleConfirm()
    }
  }

  const handleClose = (): void => {
    if (loggingIn) {
      return
    }

    if (openedLogin) {
      closeLogin()
    }
  }

  const handleOpen = (): void => {
    nameField.reset()

    passField.reset()

    emailField.reset()

    codeField.reset()

    setMode(Mode.Login)

    openLogin()
  }

  const handleLogout = async (): Promise<void> => {
    if (loggingOut) {
      return
    }

    setLoggingOut(true)

    try {
      if (validToken) {
        await fetchClient({
          endpoint: Endpoint.Evict,
          method: HttpMethod.DELETE,
          token: validToken
        } satisfies IFetchClientSettings)
      }

      const salutation = user ? `, ${user.name}` : ""

      showNotification({
        color: "var(--accent-green)",
        icon: <IconLogout color="var(--text-primary)" size={20} />,
        message: `You are now logged out${salutation}.`,
        title: "Logged Out"
      })

      await resetUserAndRefresh()

      closeLogout()
    } catch (e: unknown) {
      handleError(e)
    } finally {
      setLoggingOut(false)
    }
  }

  const substancesDisplay = useMemo(
    (): ISubstanceDisplay[] =>
      substances
        ? substances.map(
            (s: ISubstance): ISubstanceDisplay =>
              ({
                cost: s.cost,
                id: s.id ?? 0,
                label: (
                  <Tooltip label={s.name}>
                    <Text size="sm">{s.name}</Text>
                  </Tooltip>
                ),
                value: s.name
              }) satisfies ISubstanceDisplay
          )
        : [],
    [substances]
  )

  const renderPage = (): JSX.Element => {
    if (!validToken) {
      return <StatePanel description="Please log in to continue." title="Not Logged In" />
    }

    const sharedProps = {
      allSubstances: substances,
      selectedSubstance,
      setSelectedSubstance,
      substances: substancesDisplay,
      user: validToken
    } satisfies ISubstancesProps

    switch (page) {
      case Page.Home: {
        if (isLoading || isValidating) {
          return loading
        }

        if (substances && substances.length > 0) {
          return (
            <Suspense fallback={loading}>
              <Home {...sharedProps} />
            </Suspense>
          )
        }

        return (
          <Paper>
            <Stack>
              <Substances {...sharedProps} isHome={true} />
              <StatePanel description="Please add a substance to continue." title="No Substances Found" />
            </Stack>
          </Paper>
        )
      }
      case Page.Stats:
        return (
          <Suspense fallback={loading}>
            <Stats {...sharedProps} />
          </Suspense>
        )
      case Page.Milestones:
        return (
          <Suspense fallback={loading}>
            <Milestones {...sharedProps} />
          </Suspense>
        )
      case Page.Settings:
        return (
          <Suspense fallback={loading}>
            <Settings {...sharedProps} />
          </Suspense>
        )
      default:
        return <StatePanel description={`Page (${page}) not defined.`} title="Unknown Page" />
    }
  }

  useEffect((): (() => void) | undefined => {
    if (!validToken) {
      return
    }

    const interval = setInterval((): void => {
      const { date } = getSelectedSubstance()

      if (date) {
        setDisplay(date)
      }
    }, INTERVAL_MS)

    return (): void => {
      clearInterval(interval)
    }
  }, [validToken, getSelectedSubstance, setDisplay])

  useEffect((): void => {
    if (soberUser === INVALID_USER) {
      resetSoberUser()
    }
  }, [resetSoberUser, soberUser])

  const inputStyles = {
    input: {
      background: "var(--bg-login-input)",
      borderColor: "var(--border-login-input)"
    }
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: not needed
  useEffect((): void => {
    if (openedLogin) {
      nameField.validate().catch(handleError)

      emailField.validate().catch(handleError)

      passField.validate().catch(handleError)

      codeField.validate().catch(handleError)
    }
  }, [openedLogin])

  const celebratedRef = useRef<boolean>(false)

  useEffect((): void => {
    if (!validToken) {
      celebratedRef.current = false

      return
    }

    if (celebratedRef.current || !user || !substances || substances.length === 0) {
      return
    }

    const now = dayjs()

    const seen = dayjs(user.seen)

    const milestones = substances
      .flatMap((s: ISubstance): IMilestoneReached[] =>
        getMilestones(s.date, now)
          .filter((m: IMilestone): boolean => m.completed && m.targetDate.isAfter(seen))
          .map(
            (m: IMilestone): IMilestoneReached => ({
              date: m.targetDate,
              label: m.label,
              value: s.name
            })
          )
      )
      .sort(
        (a: IMilestoneReached, b: IMilestoneReached): number =>
          a.date.unix() - b.date.unix() || a.value.localeCompare(b.value)
      )

    if (milestones.length === 0) {
      return
    }

    confetti({
      colors: getAllColors(),
      disableForReducedMotion: true,
      origin: { y: 0.7 },
      particleCount: 70
    })?.catch(handleError)

    const [first] = milestones

    if (first) {
      showNotification({
        color: "var(--accent-orange)",
        icon: <IconConfetti color="var(--text-dark)" size={20} />,
        message: (
          <Stack gap={2}>
            {milestones.map(
              (m: IMilestoneReached): JSX.Element => (
                <Text key={`${m.value}-${m.label}`} size="sm">
                  <Text fw="bold" span={true}>
                    {m.value}
                  </Text>
                  : {m.label} ({m.date.format(DATETIME_FORMAT_MILESTONE)})
                </Text>
              )
            )}
          </Stack>
        ),
        title: "Milestone Reached"
      })
    }

    if (env.DEBUG) {
      info(
        `Milestones reached: ${milestones
          .map((m: IMilestoneReached): string => `${m.value}: ${m.label} (${m.date.format(DATETIME_FORMAT_MILESTONE)})`)
          .join(", ")}`
      )
    }

    celebratedRef.current = true
  }, [validToken, user, substances])

  const labels = {
    [Mode.Forgot]: "Send Code",
    [Mode.Login]: "Log In",
    [Mode.Register]: "Register",
    [Mode.Reset]: "Reset Password"
  } as const

  const label = labels[mode]

  return (
    <>
      <Modal closeOnClickOutside={!loggingIn} closeOnEscape={!loggingIn} onClose={handleClose} opened={openedLogin}>
        <Stack align="center" gap="lg">
          <Logo />
          {isRegister && (
            <Tooltip label="Name">
              <TextInput
                {...nameField.getInputProps()}
                autoFocus={isRegister}
                data-autofocus={true}
                disabled={loggingIn}
                leftSection={<IconUser size={20} />}
                maxLength={MAX_LEN_STR}
                onKeyDown={handleKeyDown}
                placeholder="Enter name…"
                required={true}
                styles={inputStyles}
                w="100%"
              />
            </Tooltip>
          )}
          <Tooltip label="Email">
            <TextInput
              {...emailField.getInputProps()}
              autoComplete="email"
              autoFocus={!(isRegister || isReset)}
              data-autofocus={!(isRegister || isReset)}
              disabled={loggingIn || isReset}
              leftSection={<IconMail size={20} />}
              maxLength={MAX_LEN_EMAIL}
              onKeyDown={handleKeyDown}
              placeholder="Enter email…"
              required={true}
              styles={inputStyles}
              w="100%"
            />
          </Tooltip>
          {isReset && (
            <Stack align="center" gap="sm" w="100%">
              <PinInput
                {...codeField.getInputProps()}
                autoFocus={true}
                disabled={loggingIn}
                error={Boolean(codeField.error)}
                length={OTP_LEN}
                oneTimeCode={true}
                onKeyDown={handleKeyDown}
                type="number"
              />
              {typeof codeField.error === "string" && <Input.Error>{codeField.error}</Input.Error>}
            </Stack>
          )}
          {!isForgot && (
            <Tooltip label={isReset ? "New Password" : "Password"}>
              <PasswordInput
                {...passField.getInputProps()}
                autoComplete={isLogin ? "current-password" : "new-password"}
                disabled={loggingIn}
                leftSection={<IconLock size={20} />}
                maxLength={MAX_LEN_STR}
                onKeyDown={handleKeyDown}
                placeholder={isReset ? "Enter new password…" : "Enter password…"}
                required={true}
                styles={inputStyles}
                w="100%"
              />
            </Tooltip>
          )}
          <Group justify="space-between" w="90%">
            {isLogin ? (
              <>
                <Tooltip label="Forgot Password">
                  <Anchor
                    c="var(--text-muted)"
                    component="button"
                    disabled={loggingIn}
                    fz="sm"
                    onClick={(): void => switchMode(Mode.Forgot)}
                    type="button">
                    Forgot Password?
                  </Anchor>
                </Tooltip>
                <Tooltip label="Register">
                  <Anchor
                    c="var(--text-muted)"
                    component="button"
                    disabled={loggingIn}
                    fz="sm"
                    onClick={(): void => switchMode(Mode.Register)}
                    type="button">
                    Register
                  </Anchor>
                </Tooltip>
              </>
            ) : (
              <Tooltip label="Back">
                <Anchor
                  c="var(--text-muted)"
                  component="button"
                  disabled={loggingIn}
                  fz="sm"
                  onClick={(): void => switchMode(Mode.Login)}
                  type="button">
                  <Group gap={4}>
                    <IconArrowLeft size={20} />
                    <span>Back to Login</span>
                  </Group>
                </Anchor>
              </Tooltip>
            )}
          </Group>
          <Group justify="flex-end" w="100%">
            <Tooltip label="Cancel">
              <Button
                c="var(--text-primary)"
                disabled={loggingIn}
                leftSection={<IconX size={20} />}
                onClick={handleClose}
                style={{
                  borderColor: "var(--accent-red)"
                }}
                variant="outline">
                Cancel
              </Button>
            </Tooltip>
            <Tooltip label={label}>
              <Button
                bg="var(--gradient-primary)"
                c="var(--text-dark)"
                disabled={isSubmitDisabled}
                leftSection={isRegister ? <IconUserPlus size={20} /> : <IconLogin size={20} />}
                loading={loggingIn}
                onClick={handleConfirm}>
                {label}
              </Button>
            </Tooltip>
          </Group>
        </Stack>
      </Modal>
      <Modal closeOnClickOutside={!loggingOut} closeOnEscape={!loggingOut} onClose={closeLogout} opened={openedLogout}>
        <Stack>
          <Text c="var(--text-primary)" fw="bold" size="xl">
            Log out
          </Text>
          <Text c="var(--accent-red)">Are you sure you want to log out?</Text>
          <Group justify="flex-end">
            <Tooltip label="Cancel">
              <Button
                c="var(--text-primary)"
                data-autofocus={true}
                disabled={loggingOut}
                leftSection={<IconX size={20} />}
                onClick={closeLogout}
                style={{
                  borderColor: "var(--accent-red)"
                }}
                variant="outline">
                Cancel
              </Button>
            </Tooltip>
            <Tooltip label="Log Out">
              <Button
                bg="var(--gradient-remove)"
                c="var(--text-primary)"
                disabled={loggingOut}
                leftSection={<IconLogout size={20} />}
                loading={loggingOut}
                onClick={handleLogout}>
                Log Out
              </Button>
            </Tooltip>
          </Group>
        </Stack>
      </Modal>
      <Support closeSupport={closeSupport} openedSupport={openedSupport} />
      <AppShell
        footer={{ height: 28 }}
        header={{ height: 60 }}
        layout="alt"
        navbar={{
          breakpoint: "sm",
          collapsed: { mobile: !openedNav },
          width: 260
        }}
        padding={0}>
        <AppShell.Navbar
          bg="var(--gradient-sidebar)"
          p="md"
          style={{
            borderRight: "1px solid var(--border-default)"
          }}>
          <Stack h="100%">
            <Logo />
            <Stack mt="lg">
              {navItems.map((item: INav<Page>): JSX.Element => {
                const Icon = item.icon
                const isActive = page === item.value
                const isHidden = item.value !== Page.Home && (!validToken || (substances?.length ?? 0) === 0)

                return (
                  <Tooltip key={item.value} label={item.label}>
                    <NavLink
                      active={isActive}
                      bdrs={12}
                      bg={isActive ? "var(--bg-active)" : "transparent"}
                      c={isActive ? "var(--accent-red)" : "var(--text-secondary)"}
                      data-testid={`nav-${item.value}`}
                      hidden={isHidden}
                      label={item.label}
                      leftSection={<Icon size={24} />}
                      onClick={(): void => {
                        setPage(item.value)

                        closeNav()
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                )
              })}
              {/* ! FOR TESTING */}
              {validToken ? (
                <>
                  <Tooltip label="Click Me #1">
                    <NavLink
                      c="var(--accent-orange)"
                      label="YAY¹"
                      leftSection={<IconStar size={24} />}
                      onClick={(): void => {
                        closeNav()
                        confetti({
                          colors: getAllColors(),
                          disableForReducedMotion: true,
                          origin: { y: 0.7 },
                          particleCount: 70
                        })
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                  <Tooltip label="Click Me #2">
                    <NavLink
                      c="var(--accent-orange)"
                      label="YAY²"
                      leftSection={<IconStar size={24} />}
                      onClick={(): void => {
                        closeNav()
                        new JSConfetti().addConfetti({ confettiColors: getAllColors() }).catch(handleError)
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                  <Tooltip label="Click Me #3">
                    <NavLink
                      c="var(--accent-orange)"
                      label="YAY³"
                      leftSection={<IconStar size={24} />}
                      onClick={(): void => {
                        closeNav()
                        balloons().catch(handleError)
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                  <Tooltip label="Click Me #4">
                    <NavLink
                      c="var(--accent-orange)"
                      label="YAY⁴"
                      leftSection={<IconStar size={24} />}
                      onClick={(): void => {
                        closeNav()
                        confetti({
                          colors: getAllColors(),
                          disableForReducedMotion: true,
                          origin: { y: 0.7 },
                          particleCount: 70
                        })
                        new JSConfetti().addConfetti({ confettiColors: getAllColors() }).catch(handleError)
                        balloons().catch(handleError)
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                  <Tooltip label="Toggle Banner">
                    <NavLink
                      c="var(--accent-orange)"
                      label="BANNER"
                      leftSection={<IconStar size={24} />}
                      onClick={(): void => {
                        closeNav()
                        setUseNew(!useNew)
                      }}
                      p="12px 14px"
                      styles={{
                        label: {
                          fontWeight: "bold"
                        }
                      }}
                    />
                  </Tooltip>
                </>
              ) : null}
              {/* ! FOR TESTING */}
            </Stack>
            <Box mt="auto">
              <Divider color="var(--border-default)" mb="md" />
              <Stack align="center" py="xs">
                <IconHeartHandshake color="var(--accent-green)" size={24} />
                <Text c="var(--text-secondary)" size="sm" ta="center">
                  This too shall pass.
                </Text>
              </Stack>
            </Box>
          </Stack>
        </AppShell.Navbar>
        <AppShell.Header
          bg="var(--bg-secondary)"
          px="lg"
          style={{
            borderBottom: "1px solid var(--border-default)"
          }}>
          <Group h="100%" justify="space-between">
            <Group>
              <Burger color="var(--text-primary)" hiddenFrom="sm" onClick={toggleNav} opened={openedNav} size="sm" />
            </Group>
            <Group>
              {/* * NOTE: for desktop */}
              <Tooltip label="Get Support">
                <Button
                  c="var(--text-secondary)"
                  leftSection={<IconLifebuoy size={18} />}
                  onClick={openSupport}
                  size="xs"
                  variant="subtle"
                  visibleFrom="sm">
                  Get Support
                </Button>
              </Tooltip>
              {/* * NOTE: for mobile */}
              <Tooltip label="Get Support">
                <ActionIcon
                  aria-label="Get Support"
                  c="var(--text-secondary)"
                  hiddenFrom="sm"
                  onClick={openSupport}
                  size="lg"
                  variant="subtle">
                  <IconLifebuoy size={20} />
                </ActionIcon>
              </Tooltip>
              {validToken ? (
                <Tooltip label="Log Out">
                  <UserAvatar name={user?.name ?? "User"} onClick={openLogout} seed={user?.avatarSeed ?? undefined} />
                </Tooltip>
              ) : (
                <Tooltip label="Log In">
                  <Avatar color="var(--text-secondary)" data-testid="login" onClick={handleOpen} size={32}>
                    <IconUser size={24} />
                  </Avatar>
                </Tooltip>
              )}
            </Group>
          </Group>
        </AppShell.Header>
        <AppShell.Main
          bg="var(--bg-primary)"
          c="var(--text-primary)"
          display="flex"
          style={{ flexDirection: "column" }}>
          <Stack
            flex={1}
            maw={1800}
            mx="auto"
            pb="sm"
            pt={{
              base: "md",
              md: "xl"
            }}
            px={{
              base: "md",
              md: "xl"
            }}
            w="100%">
            <Banner page={page} useNew={useNew} />
            {renderPage()}
            {Boolean(validToken) && <Quote />}
          </Stack>
        </AppShell.Main>
        <AppShell.Footer
          bg="var(--bg-secondary)"
          style={{
            borderTop: "1px solid var(--border-default)"
          }}>
          <Group gap="xs" h="100%" justify="center" wrap="nowrap">
            <Text c="var(--accent-orange)" size="xxs">
              ᓚᗢ
            </Text>
            <Text c="var(--accent-green)" size="xxs">
              〃
            </Text>
            <Text c="var(--accent-blue)" size="xxs">
              <Box c="var(--text-secondary)" component="sup">
                UI
              </Box>{" "}
              v{version}
            </Text>
            <Text c="var(--accent-green)" size="xxs">
              〃
            </Text>
            <Text c="var(--accent-red)" size="xxs">
              &copy; 2026 postfmly
            </Text>
            <Text c="var(--accent-green)" size="xxs">
              〃
            </Text>
            <Text c="var(--accent-blue)" component="div" size="xxs">
              <Box c="var(--text-secondary)" component="sup">
                API
              </Box>{" "}
              <Suspense fallback={<Skeleton display="inline-block" height={10} width={24} />}>
                <ApiVersion />
              </Suspense>
            </Text>
            <Text c="var(--accent-green)" size="xxs">
              〃
            </Text>
            <Text c="var(--accent-orange)" size="xxs">
              𑄝ᓗ
            </Text>
          </Group>
        </AppShell.Footer>
      </AppShell>
    </>
  )
}
