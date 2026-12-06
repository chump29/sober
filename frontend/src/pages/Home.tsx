import { type ChangeEvent, type JSX } from "react"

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
  Box,
  Button,
  Checkbox,
  Grid,
  Group,
  Modal,
  Paper,
  RollingNumber,
  Stack,
  Text,
  Title,
  Tooltip
} from "@mantine/core"
import { DateTimePicker } from "@mantine/dates"
import { useDisclosure } from "@mantine/hooks"
import { hideNotification, showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable } from "@postfmly/types"

import { default as dayjs } from "dayjs"

import { Coin } from "../components/Coin.tsx"
import { Substances } from "../components/Substances.tsx"
import { env } from "./../env.ts"
import { useUpdateSubstance } from "../hooks/mutate.ts"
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
import { currencyFormatter, handleError, Metric, validate } from "../utils/index.ts"
import { type IDisplayStats } from "../utils/interfaces/IDisplay.ts"
import { type IMetric } from "../utils/interfaces/IMetric.ts"
import { type ISubstance } from "../utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../utils/interfaces/ISubstancesProps.ts"
import {
  DATETIME_FORMAT,
  DATETIME_FORMAT_OUTPUT,
  DATETIME_FORMAT_SHORT_OUTPUT,
  DATETIME_MANTINE,
  DateTimeSchema,
  StatsType
} from "../utils/schemas.ts"

import "@mantine/dates/styles.css"
import "./Home.css"

const metrics: IMetric[] = [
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
] as const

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

  const { isMutating: isUpdating, trigger: update } = useUpdateSubstance(user)

  const handleResetDate = async (): Promise<void> => {
    // * NOTE: add 1 second skew
    await handleChangeDate(dayjs().subtract(1, "second").format(DATETIME_MANTINE), { isReset: true, isShowTime: true })

    closeReset()
  }

  interface IHandleChangeDateOptions {
    isReset?: boolean
    isShowTime?: boolean
  }

  const handleChangeDate = async (datetime: string, options: IHandleChangeDateOptions = {}): Promise<void> => {
    const { id } = selectedSubstance

    // catches all falsy possibilities
    if (!(user && id) || isUpdating) {
      return
    }

    const formattedDate = dayjs(datetime).format(DATETIME_FORMAT) // convert from DATETIME_MANTINE

    const date = validate(formattedDate, DateTimeSchema)

    if (!date) {
      return
    }

    const data = await update({
      ...selectedSubstance,
      date,
      showTime: options.isShowTime ?? selectedSubstance.showTime
    } satisfies ISubstance)

    if (!data) {
      const message = `Could not update ${selectedSubstance.name}`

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

    const message = options.isReset === undefined ? "Updated" : "Reset"

    hideNotification("update") // only show single notification
    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${message} sober date to ${dayjs(datetime).format(DATETIME_FORMAT_OUTPUT)} for ${selectedSubstance.name}.`,
      title: "Saved"
    })

    if (env.DEBUG) {
      info(`New sober date for ${data.name}: ${date}`)
    }
  }

  const handleSetTime = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const { checked } = e.currentTarget

    const now = dayjs()

    const newDate = checked
      ? dayjs(selectedSubstance.date)
          .set("hour", now.hour())
          .set("minute", now.minute())
          .set("second", now.second())
          .set("millisecond", now.millisecond())
          .format(DATETIME_FORMAT)
      : dayjs(selectedSubstance.date).startOf("day").format(DATETIME_FORMAT)

    await handleChangeDate(newDate, { isShowTime: checked })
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

  return (
    <>
      <Modal closeOnClickOutside={!isUpdating} closeOnEscape={!isUpdating} onClose={closeReset} opened={openedReset}>
        <Stack>
          <Text c="var(--text-primary)" fw="bold" size="xl">
            Reset Substance
          </Text>
          <Text c="var(--accent-red)">
            Are you sure you want to reset{" "}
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
                  borderColor: "var(--accent-red)"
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
                onClick={handleResetDate}>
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
                    <IconCalendarClock size={20} />
                    <Text c="var(--text-primary)" fw="bold">
                      {"Sober Since".toUpperCase()}
                    </Text>
                  </Group>
                  <Tooltip label="Reset">
                    <Button
                      color="var(--accent-orange)"
                      disabled={!selectedSubstance.name || isUpdating}
                      leftSection={<IconRefresh size={20} />}
                      onClick={openReset}
                      size="xs"
                      variant="outline">
                      Reset
                    </Button>
                  </Tooltip>
                </Group>
                <Tooltip label="Set Sober Date">
                  <DateTimePicker
                    disabled={!selectedSubstance.name}
                    dropdownType="modal"
                    firstDayOfWeek={0}
                    highlightToday={true}
                    maxDate={dayjs().toDate()}
                    onChange={async (val: Nullable<string>): Promise<void> => {
                      if (val !== null) {
                        // * NOTE: format is DATETIME_MANTINE
                        await handleChangeDate(val)
                      }
                    }}
                    pointer={true}
                    styles={{
                      calendarHeaderLevel: {
                        backgroundColor: "var(--bg-primary)"
                      },
                      input: {
                        textAlign: "center"
                      },
                      submitButton: {
                        backgroundColor: "var(--bg-primary)"
                      }
                    }}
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
                    value={selectedSubstance.date}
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
                  <Group align="center" wrap="nowrap">
                    <Box
                      bdrs={999}
                      bg={`var(--bg-${metric.label})`}
                      c={`var(--text-${metric.label})`}
                      display="flex"
                      h={48}
                      style={{
                        alignItems: "center",
                        flexShrink: 0,
                        justifyContent: "center"
                      }}
                      visibleFrom="sm"
                      w={48}>
                      <Icon size={32} />
                    </Box>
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
                          <IconCircleOff
                            style={{
                              height: "clamp(1rem, 2vw, 1.5rem)",
                              width: "clamp(1rem, 2vw, 1.5rem)"
                            }}
                          />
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
        {selectedSubstance.showCost === true && cost && (
          <Paper bg="var(--gradient-savings)">
            <Group justify="center" wrap="nowrap">
              <Box
                bdrs={999}
                bg="var(--bg-savings)"
                c="var(--text-savings)"
                display="flex"
                h={48}
                style={{
                  alignItems: "center",
                  flexShrink: 0,
                  justifyContent: "center"
                }}
                visibleFrom="sm"
                w={48}>
                <IconPigMoney size={32} />
              </Box>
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
              closeCoin={closeCoin}
              months={Math.trunc(stats.months)}
              openCoin={openCoin}
              openedCoin={openedCoin}
              years={Math.trunc(stats.years)}
            />
          )}
      </Stack>
    </>
  )
}
