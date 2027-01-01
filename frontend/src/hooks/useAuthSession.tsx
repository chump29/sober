import { type JSX, useEffect, useEffectEvent, useMemo, useRef, useState } from "react"

import { IconConfetti, IconLogout } from "@tabler/icons-react"

import { Stack, Text, Tooltip } from "@mantine/core"
import { useInterval, useLocalStorage, useViewportSize } from "@mantine/hooks"
import { showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { default as dayjs } from "dayjs"
import { dequal as equal } from "dequal/lite"
import { balloon, confetti, fire, firework } from "react-rewards"
import { unstable_serialize, useSWRConfig } from "swr"
import { default as useSWR } from "swr/immutable"
import { array } from "valibot"

import { Endpoint, HttpMethod } from "../constants/endpoints.ts"
import { DATETIME_FORMAT_MILESTONE, EMPTY, ONE_SECOND_IN_MS } from "../constants/shared.ts"
import { Page, Pattern, SWR_CACHE_KEY, USER_KEY, vibrate } from "../constants/ui.ts"
import { env } from "../env.ts"
import { fetchClient } from "../services/fetchClient.ts"
import { type Milestone, type MilestoneReached } from "../types/metrics.ts"
import { defaultSubstance, type SubstanceDisplay } from "../types/substances.ts"
import { getMilestones } from "../utils/calc.ts"
import { useDisplayStoreActions, useSelectedSubstance } from "../utils/displayStore.ts"
import { handleError } from "../utils/errors.ts"
import { isDefined, pluralize } from "../utils/helpers.ts"
import { getAllColors } from "../utils/palette.ts"
import {
  type FetchClientSettings,
  StringSchema,
  type Substance,
  SubstanceSchema,
  type User,
  UserSchema,
  validate
} from "../utils/schemas.ts"
import { getStartDate } from "../utils/substances.ts"

const INVALID_USER = "__INVALID_USER__"

type TokenKey = Readonly<[string, string]>

interface AuthSessionProps {
  onLogoutSuccess: () => void
  setPage: (page: Page) => void
}

interface AuthSession {
  allSubstances: Optional<Substance[]>
  fetchSubstances: (key: TokenKey) => Promise<Substance[]>
  fetchUser: (key: TokenKey) => Promise<Nullable<User>>
  handleLogout: () => Promise<void>
  isLoading: boolean
  isValidating: boolean
  loggingOut: boolean
  selectedSubstance: Substance
  setSelectedSubstance: (substance: Substance) => void
  setSoberUser: (val: string | ((prevState: Optional<string>) => Optional<string>)) => void
  substances: SubstanceDisplay[]
  user: Optional<Nullable<User>>
  validToken: Optional<string>
}

const useAuthSession = ({ onLogoutSuccess, setPage }: AuthSessionProps): AuthSession => {
  const [loggingOut, setLoggingOut] = useState<boolean>(false)

  const [soberUser, setSoberUser, resetSoberUser] = useLocalStorage<Optional<string>>({
    defaultValue: undefined,
    getInitialValueInEffect: false,
    key: USER_KEY,
    deserialize: (data: Optional<string>): Optional<string> => {
      if (!isDefined(data)) {
        return // not set
      }

      return validate(data, StringSchema) ?? INVALID_USER
    },
    serialize: (data: Optional<string>): string => (isDefined(data) ? (validate(data, StringSchema) ?? EMPTY) : EMPTY)
  })

  const validToken = soberUser === INVALID_USER ? undefined : soberUser

  const selectedSubstance = useSelectedSubstance()

  const { getSelectedSubstance, setDisplay, setSelectedSubstance } = useDisplayStoreActions()

  const { cache, mutate: updateCache } = useSWRConfig()

  const resetUserAndRefresh = async (): Promise<void> => {
    localStorage.removeItem(SWR_CACHE_KEY)

    if (cache instanceof Map) {
      cache.clear()
    }

    await updateCache(() => true, undefined, { revalidate: false })

    setSelectedSubstance(defaultSubstance)

    resetSoberUser()

    setPage(Page.Home)

    if (env.DEBUG) {
      info("User logged out")
    }
  }

  const fetchUser = async (key: TokenKey): Promise<Nullable<User>> => {
    const [, token] = key

    const cachedUser = validate(cache.get(unstable_serialize(key))?.data, UserSchema)

    if (!navigator.onLine) {
      return cachedUser
    }

    const profile = await fetchClient(
      {
        endpoint: Endpoint.User,
        method: HttpMethod.GET,
        token
      } satisfies FetchClientSettings,
      UserSchema
    )

    if (profile === null) {
      if (navigator.onLine) {
        await resetUserAndRefresh()
      }

      return cachedUser
    }

    if (env.DEBUG) {
      info(`User logged in: ${profile.name} (${profile.email})`)
    }

    return profile
  }

  const isValidToken = isDefined(validToken)

  const { data: user } = useSWR<Nullable<User>>(isValidToken ? [Endpoint.User, validToken] : null, fetchUser)

  const fetchSubstances = async (key: TokenKey): Promise<Substance[]> => {
    const [, token] = key

    const cachedSubstances = validate(cache.get(unstable_serialize(key))?.data, array(SubstanceSchema)) ?? []

    if (!navigator.onLine) {
      return cachedSubstances
    }

    const data = await fetchClient(
      {
        endpoint: Endpoint.Substances,
        method: HttpMethod.GET,
        token
      } satisfies FetchClientSettings,
      array(SubstanceSchema)
    )

    const fetchedSubstances = data ?? cachedSubstances

    if (env.DEBUG) {
      info(`Got ${pluralize("substance", fetchedSubstances.length)} from API`)
    }

    return fetchedSubstances
  }

  const {
    data: allSubstances,
    isLoading,
    isValidating
  } = useSWR<Substance[]>(isValidToken ? [Endpoint.Substances, validToken] : null, fetchSubstances)

  const syncSelectedSubstance = useEffectEvent((rawSubstances: Optional<Substance[]>): void => {
    if (!isDefined(rawSubstances)) {
      return
    }

    const subs = validate(rawSubstances, array(SubstanceSchema))

    if (!isDefined(subs)) {
      setSelectedSubstance(defaultSubstance)

      return
    }

    const selectedSubstanceNow = getSelectedSubstance()

    const substance = subs.find((sub: Substance): boolean => sub.name === selectedSubstanceNow.name) ?? subs[0]

    if (!isDefined(substance)) {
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
      info(`Setting substance to: ${substance.name} on ${getStartDate(substance)}`)
    }
  })

  useEffect((): void => {
    queueMicrotask((): void => {
      syncSelectedSubstance(allSubstances)
    })
  }, [allSubstances])

  const handleLogout = async (): Promise<void> => {
    if (loggingOut) {
      return
    }

    setLoggingOut(true)

    try {
      if (isValidToken) {
        await fetchClient({
          endpoint: Endpoint.Evict,
          method: HttpMethod.DELETE,
          token: validToken
        } satisfies FetchClientSettings)
      }

      const salutation = isDefined(user) ? `, ${user.name}` : EMPTY

      showNotification({
        color: "var(--accent-green)",
        icon: <IconLogout color="var(--text-dark)" size={20} />,
        message: `You are now logged out${salutation}.`,
        title: "Logged Out"
      })

      await resetUserAndRefresh()

      onLogoutSuccess()
    } catch (e: unknown) {
      handleError(e)
    } finally {
      setLoggingOut(false)
    }
  }

  const substances = useMemo(
    (): SubstanceDisplay[] =>
      isDefined(allSubstances)
        ? allSubstances.map(
            (s: Substance): SubstanceDisplay =>
              ({
                cost: s.cost,
                id: s.id ?? 0,
                label: (
                  <Tooltip label={s.name}>
                    <Text size="sm">{s.name}</Text>
                  </Tooltip>
                ),
                value: s.name
              }) satisfies SubstanceDisplay
          )
        : [],
    [allSubstances]
  )

  const onTick = useEffectEvent((): void => {
    const startDate = getStartDate(getSelectedSubstance())

    if (isDefined(startDate)) {
      setDisplay(startDate)
    }
  })

  const { start, stop } = useInterval(onTick, ONE_SECOND_IN_MS)

  useEffect((): Optional<() => void> => {
    if (!isValidToken) {
      stop()

      return
    }

    queueMicrotask(onTick)

    start()

    return stop // cleanup
  }, [isValidToken, start, stop])

  useEffect((): void => {
    if (soberUser === INVALID_USER) {
      resetSoberUser()
    }
  }, [resetSoberUser, soberUser])

  const celebratedRef = useRef<boolean>(false)

  const { height, width } = useViewportSize()

  const triggerCelebration = useEffectEvent((): void => {
    const viewportWidth = width > 0 ? width : window.innerWidth
    const viewportHeight = height > 0 ? height : window.innerHeight

    const THREE = 3
    const LOWER_THIRD = 2 / THREE

    const colors = getAllColors()

    const origin = {
      x: viewportWidth / 2,
      y: viewportHeight * LOWER_THIRD
    }

    const confettiOptions = {
      config: {
        colors,
        drag: 1.5,
        spread: 120
      },
      origin
    }

    const balloonOptions = {
      config: {
        colors,
        count: 20,
        gravity: -500,
        spread: 180,
        velocity: 750
      },
      origin
    }

    const fireworkOptions = {
      config: {
        colors,
        count: 5,
        drag: 1.5,
        radius: 250,
        spread: 180
      },
      origin
    }

    fire(confetti, confettiOptions)
    fire(balloon, balloonOptions)
    fire(firework, fireworkOptions)

    vibrate([Pattern.Short, Pattern.Long, Pattern.Medium])
  })

  useEffect((): void => {
    if (!isValidToken) {
      celebratedRef.current = false

      return
    }

    if (celebratedRef.current || !isDefined(user) || !isDefined(allSubstances)) {
      return
    }

    const now = dayjs()

    const seen = dayjs(user.seen)

    const milestones = allSubstances
      .flatMap((s: Substance): MilestoneReached[] =>
        getMilestones(getStartDate(s), now)
          .filter((m: Milestone): boolean => m.completed && m.targetDate.isAfter(seen))
          .map(
            (m: Milestone): MilestoneReached => ({
              date: m.targetDate,
              label: m.label,
              value: s.name
            })
          )
      )
      .sort(
        (a: MilestoneReached, b: MilestoneReached): number =>
          a.date.unix() - b.date.unix() || a.value.localeCompare(b.value)
      )

    if (milestones.length === 0) {
      return
    }

    triggerCelebration()

    const [first] = milestones

    if (first) {
      showNotification({
        color: "var(--accent-orange)",
        icon: <IconConfetti color="var(--text-dark)" size={20} />,
        message: (
          <Stack gap={2}>
            {milestones.map(
              (m: MilestoneReached): JSX.Element => (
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
          .map((m: MilestoneReached): string => `${m.value}: ${m.label} (${m.date.format(DATETIME_FORMAT_MILESTONE)})`)
          .join(", ")}`
      )
    }

    celebratedRef.current = true
  }, [allSubstances, isValidToken, user])

  return {
    allSubstances,
    fetchSubstances,
    fetchUser,
    handleLogout,
    isLoading,
    isValidating,
    loggingOut,
    selectedSubstance,
    setSelectedSubstance,
    setSoberUser,
    substances,
    user,
    validToken
  }
}

export { useAuthSession }
