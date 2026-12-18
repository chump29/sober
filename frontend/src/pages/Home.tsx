import { type ChangeEvent, type CSSProperties, type JSX } from "react"

import {
  IconCalendar,
  IconCalendarClock,
  IconCalendarDue,
  IconCalendarEvent,
  IconCalendarMonth,
  IconCalendarWeek,
  IconCheck,
  IconCircleOff,
  IconClock,
  IconExclamationCircle,
  IconHourglass,
  IconPigMoney,
  IconRefresh,
  IconStopwatch,
  IconTrash,
  IconX
} from "@tabler/icons-react"

import {
  Button,
  Checkbox,
  Grid,
  Group,
  Modal,
  Paper,
  RollingNumber,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip
} from "@mantine/core"
import { DateTimePicker, type DateTimePickerProps } from "@mantine/dates"
import { useDisclosure } from "@mantine/hooks"
import { hideNotification, showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable } from "@postfmly/types"

import { default as dayjs } from "dayjs"

import { Coin } from "../components/Coin.tsx"
import { Substances } from "../components/Substances.tsx"
import { env } from "./../env.ts"
import { useResetSubstance, useUpdateStreak, useUpdateSubstance } from "../hooks/mutate.ts"
import {
  useCost,
  useDays,
  useFortnights,
  useHours,
  useMinutes,
  useMonths,
  useSeconds,
  useWeeks,
  useYears
} from "../utils/displayStore.ts"
import { currencyFormatter, handleError, isDefined, Metric, validate } from "../utils/index.ts"
import { type IDisplayStats } from "../utils/interfaces/IDisplay.ts"
import { type IMetric } from "../utils/interfaces/IMetric.ts"
import { getStartDate, type IStreak, type ISubstance } from "../utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../utils/interfaces/ISubstancesProps.ts"
import {
  DATETIME_FORMAT,
  DATETIME_FORMAT_OUTPUT,
  DATETIME_FORMAT_SHORT_OUTPUT,
  DATETIME_MANTINE,
  DateTimeSchema,
  type IUpdateStreak,
  StatsType
} from "../utils/schemas.ts"

import "@mantine/dates/styles.css"
import "./Home.css"

const metrics: readonly IMetric[] = [
  {
    icon: IconStopwatch,
    label: Metric.Seconds
  },
  {
    icon: IconClock,
    label: Metric.Minutes
  },
  {
    icon: IconHourglass,
    label: Metric.Hours
  },
  {
    icon: IconCalendarEvent,
    label: Metric.Days
  },
  {
    icon: IconCalendarWeek,
    label: Metric.Weeks
  },
  {
    icon: IconCalendarDue,
    label: Metric.Fortnights
  },
  {
    icon: IconCalendarMonth,
    label: Metric.Months
  },
  {
    icon: IconCalendar,
    label: Metric.Years
  }
]

const dateTimePickerStyles: DateTimePickerProps["styles"] = {
  calendarHeaderLevel: {
    backgroundColor: "var(--bg-primary)"
  },
  input: {
    textAlign: "center"
  },
  submitButton: {
    backgroundColor: "var(--bg-primary)"
  }
}

export const Home = ({
  allSubstances,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: ISubstancesProps): JSX.Element => {
  const [openedCoin, { open: openCoin, close: closeCoin }] = useDisclosure(false)
  const [openedReset, { open: openReset, close: closeReset }] = useDisclosure(false)

  const cost = useCost()

  const { isMutating: isUpdatingSubstance, trigger: updateSubstance } = useUpdateSubstance(user)
  const { isMutating: isResettingSubstance, trigger: reset } = useResetSubstance(user)
  const { isMutating: isUpdatingStreak, trigger: updateStreak } = useUpdateStreak(user)

  const isUpdating = isUpdatingSubstance || isResettingSubstance || isUpdatingStreak

  const startDate = getStartDate(selectedSubstance)

  const previousStreak = selectedSubstance.streaks.findLast((s: IStreak): boolean => isDefined(s.endDate))

  const today = dayjs().format(DATETIME_MANTINE)

  const minDate = isDefined(previousStreak?.endDate)
    ? dayjs(previousStreak.endDate).startOf("day").format(DATETIME_MANTINE)
    : undefined

  const handleResetStreak = async (): Promise<void> => {
    const { id } = selectedSubstance

    if (!isDefined(user) || id === undefined || isUpdating) {
      return
    }

    const data = await reset(id)

    if (data === null) {
      const message = `Could not reset streak for ${selectedSubstance.name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Reset Streak Failed"
      })

      handleError(message)

      return
    }

    setSelectedSubstance(data)

    closeReset()

    showNotification({
      icon: <IconCheck size={16} />,
      message: `Reset streak for ${data.name}.`,
      title: "Reset Streak"
    })

    if (env.DEBUG) {
      info(`Reset streak for ${data.name}`)
    }
  }

  const handleChangeDate = async (
    newDate: Nullable<string>,
    options: { readonly isShowTime?: boolean } = {}
  ): Promise<void> => {
    const { id } = selectedSubstance

    if (!isDefined(user) || id === undefined || !isDefined(newDate) || isUpdating) {
      return
    }

    let date = validate(dayjs(newDate).format(DATETIME_FORMAT), DateTimeSchema) // convert from DATETIME_MANTINE

    if (!isDefined(date) || (date === startDate && options.isShowTime === undefined)) {
      return
    }

    if (dayjs(date).isAfter(dayjs())) {
      date = dayjs().format(DATETIME_FORMAT)
    }

    if (isDefined(previousStreak?.endDate) && dayjs(date).isBefore(dayjs(previousStreak.endDate))) {
      date = dayjs(previousStreak.endDate).format(DATETIME_FORMAT)
    }

    if (options.isShowTime !== undefined) {
      await updateSubstance({
        ...selectedSubstance,
        showTime: options.isShowTime
      } satisfies ISubstance)
    }

    const data = await updateStreak({
      id,
      startDate: date
    } satisfies IUpdateStreak)

    if (data === null) {
      const message = `Could not update date for ${selectedSubstance.name}.`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Update Failed"
      })

      handleError(message)

      return
    }

    setSelectedSubstance(data)

    hideNotification("setDate") // from Substances

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `Updated sober date to ${dayjs(date).format(DATETIME_FORMAT_OUTPUT)} for ${selectedSubstance.name}.`,
      title: "Updated"
    })

    if (env.DEBUG) {
      info(`Updated sober date for ${data.name}: ${date}`)
    }
  }

  const handleSetTime = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const { checked } = e.currentTarget

    await handleChangeDate(checked ? startDate : dayjs(startDate).startOf("day").format(DATETIME_FORMAT), {
      isShowTime: checked
    })
  }

  const stats: IDisplayStats = {
    days: useDays(),
    fortnights: useFortnights(),
    hours: useHours(),
    minutes: useMinutes(),
    months: useMonths(),
    seconds: useSeconds(),
    weeks: useWeeks(),
    years: useYears()
  }

  const ICON_SIZE = "clamp(1rem, 2vw, 1.25rem)"
  const iconStyle: CSSProperties = { height: ICON_SIZE, width: ICON_SIZE }

  return (
    <>
      <Modal closeOnClickOutside={!isUpdating} closeOnEscape={!isUpdating} onClose={closeReset} opened={openedReset}>
        <Stack>
          <Text c="var(--text-primary)" fw="bold" size="xl">
            Reset Substance Streak
          </Text>
          <Text c="var(--accent-red)">
            Are you sure you want to reset streak for substance{" "}
            <Text c="var(--accent-cyan)" fw="bold" span={true}>
              {selectedSubstance.name}
            </Text>
            ?
          </Text>
          <Text c="var(--text-secondary)" size="sm">
            This will reset your sober date and all related stats to the current date and time.
          </Text>
          <Group justify="flex-end" mt="sm">
            <Tooltip label="Cancel">
              <Button
                c="var(--text-primary)"
                data-autofocus={true}
                disabled={isUpdating}
                leftSection={<IconX size={20} />}
                onClick={closeReset}
                style={{
                  borderColor: "var(--border-default)"
                }}
                variant="outline">
                Cancel
              </Button>
            </Tooltip>
            <Tooltip label="Reset">
              <Button
                bg="var(--gradient-remove)"
                c="var(--text-primary)"
                disabled={isUpdating}
                leftSection={<IconTrash size={20} />}
                loading={isUpdating}
                onClick={handleResetStreak}>
                Reset
              </Button>
            </Tooltip>
          </Group>
        </Stack>
      </Modal>
      <Stack>
        <Grid>
          <Grid.Col
            span={{
              base: 12,
              md: 5
            }}>
            <Substances
              allSubstances={allSubstances}
              isHome={true}
              selectedSubstance={selectedSubstance}
              setSelectedSubstance={setSelectedSubstance}
              substances={substances}
              user={user}
            />
          </Grid.Col>
          <Grid.Col
            span={{
              base: 12,
              md: 7
            }}>
            <Paper h="100%">
              <Stack>
                <Group justify="space-between" wrap="nowrap">
                  <Group wrap="nowrap">
                    <ThemeIcon bg="var(--bg-active)" size={36}>
                      <IconCalendarClock size={24} />
                    </ThemeIcon>
                    <Text c="var(--text-primary)" fw="bold">
                      SOBER SINCE
                    </Text>
                  </Group>
                  <Tooltip label="Reset Streak">
                    <Button
                      color="var(--accent-orange)"
                      disabled={!isDefined(selectedSubstance.name) || isUpdating}
                      leftSection={<IconRefresh size={20} />}
                      onClick={openReset}
                      size="xs"
                      variant="outline">
                      Reset Streak
                    </Button>
                  </Tooltip>
                </Group>
                <Tooltip label="Set Sober Date">
                  <DateTimePicker
                    disabled={!isDefined(selectedSubstance.name)}
                    dropdownType="modal"
                    firstDayOfWeek={0}
                    highlightToday={true}
                    maxDate={today}
                    minDate={minDate}
                    onChange={async (val: Nullable<string>): Promise<void> => {
                      if (val !== null) {
                        // * NOTE: format is DATETIME_MANTINE
                        await handleChangeDate(val)
                      }
                    }}
                    pointer={true}
                    styles={dateTimePickerStyles}
                    timePickerProps={{
                      clearable: true,
                      disabled: !selectedSubstance.showTime || isUpdating,
                      format: "12h",
                      leftSection: (
                        <Tooltip label="Set time?">
                          <Checkbox
                            checked={selectedSubstance.showTime}
                            disabled={isUpdating}
                            onChange={handleSetTime}
                          />
                        </Tooltip>
                      ),
                      withDropdown: true,
                      styles: {
                        dropdown: {
                          backgroundColor: "var(--bg-primary)"
                        },
                        input: {
                          backgroundColor: "var(--bg-primary)"
                        }
                      }
                    }}
                    value={startDate}
                    valueFormat={selectedSubstance.showTime ? DATETIME_FORMAT_OUTPUT : DATETIME_FORMAT_SHORT_OUTPUT}
                  />
                </Tooltip>
                <Text c="var(--text-muted)" fs="italic" size="xxs" ta="center">
                  Click to set sober date
                </Text>
              </Stack>
            </Paper>
          </Grid.Col>
        </Grid>
        <Grid>
          {metrics.map((metric: IMetric): JSX.Element => {
            const Icon = metric.icon

            return (
              <Grid.Col
                key={metric.label}
                span={{
                  base: 6,
                  lg: 3
                }}>
                <Paper h="100%">
                  <Group align="flex-start" wrap="nowrap">
                    <ThemeIcon bg={`var(--bg-${metric.label})`} size={36}>
                      <Icon size={24} />
                    </ThemeIcon>
                    <Stack miw={0}>
                      <Text c="var(--text-secondary)" fw="bold" lts={1} size="xs">
                        {metric.label.toUpperCase()}
                      </Text>
                      <Title
                        c={`var(--text-${metric.label})`}
                        style={{
                          fontVariantNumeric: "tabular-nums"
                        }}>
                        {stats[metric.label] === 0 ? (
                          <IconCircleOff style={iconStyle} />
                        ) : (
                          <RollingNumber thousandSeparator={true} value={stats[metric.label]} />
                        )}
                      </Title>
                    </Stack>
                  </Group>
                </Paper>
              </Grid.Col>
            )
          })}
        </Grid>
        {selectedSubstance.showCost === true && cost !== null && (
          <Paper bg="var(--gradient-savings)">
            <Group align="flex-start" justify="center" wrap="nowrap">
              <ThemeIcon bg="var(--bg-savings)" size={36}>
                <IconPigMoney size={24} />
              </ThemeIcon>
              <Stack>
                <Text c="var(--text-secondary)" fw="bold" lts={1} size="sm">
                  ESTIMATED SAVINGS
                </Text>
                <Title c="var(--accent-green)" ta="center">
                  <RollingNumber
                    decimalScale={2}
                    fixedDecimalScale={true}
                    prefix="$"
                    thousandSeparator={true}
                    value={cost.cost}
                  />
                </Title>
                <Text c="var(--text-secondary)" fs="italic" size="xxs" ta="center">
                  Based on {currencyFormatter.format(cost.costPer)} per {cost.costType}
                </Text>
              </Stack>
            </Group>
          </Paper>
        )}
        {selectedSubstance.statsType === StatsType.Alcohol &&
          selectedSubstance.showCoin === true &&
          stats.months > 0 && (
            <Coin
              close={closeCoin}
              isOpened={openedCoin}
              months={Math.trunc(stats.months)}
              open={openCoin}
              years={Math.trunc(stats.years)}
            />
          )}
      </Stack>
    </>
  )
}
