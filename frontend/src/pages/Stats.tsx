// cSpell: ignore mehta,niaaa,nida,samhsa,neuroadaptation,neurochemical,hyperexcitability,gaba

import { type CSSProperties, type JSX } from "react"

import {
  IconCalendarEvent,
  IconChartLine,
  IconCircleOff,
  IconInfoCircleFilled,
  IconPigMoney,
  IconRibbonHealth,
  type TablerIcon
} from "@tabler/icons-react"

import { LineChart, type LineChartProps } from "@mantine/charts"
import {
  Box,
  Group,
  NumberFormatter,
  Paper,
  Progress,
  RollingNumber,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip
} from "@mantine/core"
import { useMediaQuery } from "@mantine/hooks"

import { type Optional, type Prettify } from "@postfmly/types"

import { default as pluralize } from "@jarrodek/pluralize"
import { default as dayjs } from "dayjs"
import { match, P } from "ts-pattern"

import { Substances } from "../components/Substances.tsx"
import { type Chart, type Savings } from "../types/metrics.ts"
import { type SharedProps } from "../types/shared.ts"
import { type SelectDisplay } from "../types/ui.ts"
import { calculateSavings, calculateStats, getDiff, TIME } from "../utils/calc.ts"
import { useMinutes } from "../utils/displayStore.ts"
import { currencyFormatter, FACTOR, getLongestStreak, getStartDate, isDefined, Per, round } from "../utils/index.ts"
import { DATETIME_FORMAT_SHORT, StatsType } from "../utils/schemas.ts"

import "@mantine/charts/styles.css"

const X_ANGLE = -45
const X_HEIGHT_MOBILE = 45
const X_HEIGHT = 70

const DECIMALS = [
  { decimals: 8, max: 0.01 },
  { decimals: 6, max: 0.1 },
  { decimals: 4, max: 1 }
] as const

const DEFAULT_DECIMALS = 2

const getDecimalScale = (val: number): number =>
  DECIMALS.find(({ max }: { max: number }): boolean => val < max)?.decimals ?? DEFAULT_DECIMALS

/*
 * Recovery percentages are modeled using standard exponential saturation curves (1 − e⁻ᵏᵗ)
 * calibrated to clinical abstinence milestones from The Lancet (Wood et al., 2018), BMJ Open (Mehta et al., 2018),
 * NIAAA/PMC organ recovery reviews, CDC/American Cancer Society smoking cessation timelines, and NIDA/SAMHSA
 * withdrawal and neuroadaptation recovery guidelines.
 */

const K = {
  [StatsType.Alcohol]: {
    BP: 0.012,
    LONG_TERM: 0.0015,
    OVERALL: 0.0055,
    SLEEP: 0.1
  },
  [StatsType.Cannabis]: {
    FOCUS: 0.0248,
    OVERALL: 0.0333,
    SLEEP: 0.0495,
    THC: 0.0693
  },
  [StatsType.Opioids]: {
    MOOD: 0.0077,
    OVERALL: 0.0111,
    PHYSICAL: 0.1386,
    SLEEP: 0.033
  },
  [StatsType.Sedatives]: {
    ANXIETY: 0.0058,
    OVERALL: 0.0082,
    SLEEP: 0.0154,
    WITHDRAWAL: 0.0495
  },
  [StatsType.Smoking]: {
    LONG_TERM: 0.0019,
    LUNGS: 0.0111,
    OVERALL: 0.0052,
    OXYGENATION: 0.214
  },
  [StatsType.Stimulants]: {
    CARDIOVASCULAR: 0.231,
    DOPAMINE: 0.0058,
    OVERALL: 0.0082,
    SLEEP: 0.0495
  }
} as const

const recovery = (k: number, days: number): number => round(FACTOR * (1 - Math.exp(-k * days)))

type HealthStats<T extends StatsType, K extends string> = Prettify<Record<K | "overall", number> & { type: T }>
type Alcohol = HealthStats<typeof StatsType.Alcohol, "bloodPressure" | "longTerm" | "sleep">
type Cannabis = HealthStats<typeof StatsType.Cannabis, "focus" | "sleep" | "thc">
type Opioids = HealthStats<typeof StatsType.Opioids, "mood" | "physical" | "sleep">
type Sedatives = HealthStats<typeof StatsType.Sedatives, "anxiety" | "sleep" | "withdrawal">
type Smoking = HealthStats<typeof StatsType.Smoking, "longTerm" | "lungFunction" | "oxygenation">
type Stimulants = HealthStats<typeof StatsType.Stimulants, "cardiovascular" | "dopamine" | "sleep">
type Health = Alcohol | Cannabis | Opioids | Sedatives | Smoking | Stimulants

const health = (type: StatsType, days: number): Optional<Health> => {
  if (days === 0) {
    return undefined
  }

  return match<StatsType, Optional<Health>>(type)
    .with(StatsType.None, () => undefined)
    .with(StatsType.Alcohol, (): Alcohol => {
      const rates = K[StatsType.Alcohol]

      return {
        bloodPressure: recovery(rates.BP, days),
        longTerm: recovery(rates.LONG_TERM, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Alcohol
      }
    })
    .with(StatsType.Cannabis, (): Cannabis => {
      const rates = K[StatsType.Cannabis]

      return {
        focus: recovery(rates.FOCUS, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        thc: recovery(rates.THC, days),
        type: StatsType.Cannabis
      }
    })
    .with(StatsType.Opioids, (): Opioids => {
      const rates = K[StatsType.Opioids]

      return {
        mood: recovery(rates.MOOD, days),
        overall: recovery(rates.OVERALL, days),
        physical: recovery(rates.PHYSICAL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Opioids
      }
    })
    .with(StatsType.Sedatives, (): Sedatives => {
      const rates = K[StatsType.Sedatives]

      return {
        anxiety: recovery(rates.ANXIETY, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Sedatives,
        withdrawal: recovery(rates.WITHDRAWAL, days)
      }
    })
    .with(StatsType.Smoking, (): Smoking => {
      const rates = K[StatsType.Smoking]

      return {
        longTerm: recovery(rates.LONG_TERM, days),
        lungFunction: recovery(rates.LUNGS, days),
        overall: recovery(rates.OVERALL, days),
        oxygenation: recovery(rates.OXYGENATION, days),
        type: StatsType.Smoking
      }
    })
    .with(StatsType.Stimulants, (): Stimulants => {
      const rates = K[StatsType.Stimulants]

      return {
        cardiovascular: recovery(rates.CARDIOVASCULAR, days),
        dopamine: recovery(rates.DOPAMINE, days),
        overall: recovery(rates.OVERALL, days),
        sleep: recovery(rates.SLEEP, days),
        type: StatsType.Stimulants
      }
    })
    .exhaustive()
}

// * NOTE: not being exact
const DAYS_IN_MONTH = 30
const DAYS_IN_TWO_MONTHS = 60
const DAYS_IN_QUARTER = 90
const DAYS_IN_HALF_YEAR = 180
const DAYS_IN_YEAR = 365

const chart = (savings: Savings, days: number, isMobile: boolean): Chart[] => {
  const intDays = Math.trunc(days)

  const milestones: Chart[] = [
    { days: 1, label: "1 Day", savings: savings.day },
    { days: TIME.DAYS_PER_WEEK, label: "1 Week", savings: savings.week },
    { days: DAYS_IN_MONTH, label: "30 Days", savings: savings.month },
    { days: DAYS_IN_TWO_MONTHS, label: "60 Days", savings: savings.months2 },
    { days: DAYS_IN_QUARTER, label: "90 Days", savings: savings.months3 },
    { days: DAYS_IN_HALF_YEAR, label: "6 Months", savings: savings.months6 },
    { days: DAYS_IN_YEAR, label: "1 Year", savings: savings.year }
  ].filter((milestone: Chart): boolean => milestone.days !== intDays)

  return [
    ...milestones,
    { days, label: isMobile ? "Today" : `Today (${pluralize("Day", intDays, true)})`, savings: savings.today },
    { days: intDays + TIME.DAYS_PER_YEAR, label: isMobile ? "+1 Year" : "1 Year From Now", savings: savings.next }
  ].sort((a: Chart, b: Chart): number => a.days - b.days)
}

interface HealthBarItem extends SelectDisplay {
  tooltip: string
}

const HealthBars = ({ items }: { items: HealthBarItem[] }): JSX.Element => (
  <Stack gap="xs">
    {items.map(
      (item: HealthBarItem): JSX.Element => (
        <Box key={item.label}>
          <Text size="xs">{item.label}</Text>
          <Tooltip label={item.tooltip}>
            <Progress.Root>
              <Progress.Section value={item.value}>
                {item.value >= 10 && <Progress.Label>{item.value}%</Progress.Label>}
              </Progress.Section>
            </Progress.Root>
          </Tooltip>
        </Box>
      )
    )}
  </Stack>
)

const ICON_SIZE = "clamp(1rem, 2vw, 1.25rem)"
const iconStyle: CSSProperties = { height: ICON_SIZE, width: ICON_SIZE }

interface Stat {
  bg: string
  color: string
  description: string
  icon: TablerIcon
  isMoney?: boolean
  label: string
  tooltip?: string
  value?: number | Health
}

const Stat = (stat: Stat): JSX.Element => {
  const Icon = stat.icon

  const statValue = match<Pick<Stat, "isMoney" | "value">, JSX.Element>(stat)
    .with({ value: 0 }, () => <IconCircleOff style={iconStyle} />)
    .with({ isMoney: true, value: P.number }, ({ value }) => (
      <RollingNumber decimalScale={2} fixedDecimalScale={true} prefix="$" thousandSeparator={true} value={value} />
    ))
    .with({ value: P.number }, ({ value }) => <RollingNumber thousandSeparator={true} value={value} />)
    .with({ value: { type: StatsType.Alcohol } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "Sleep & Metabolic Gain",
            tooltip: "Sleep architecture, hydration, and insulin sensitivity gains",
            value: value.sleep
          },
          {
            label: "Organ & Blood Pressure Gain",
            tooltip: "Blood pressure reduction and liver fat reversal",
            value: value.bloodPressure
          },
          {
            label: "Long Term Risk Reduction",
            tooltip: "Long-term chronic disease risk reduction",
            value: value.longTerm
          },
          {
            label: "Overall Physiological Recovery",
            tooltip: "Composite recovery score across sleep, organ health, and long-term risk reduction",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: { type: StatsType.Cannabis } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "THC Clearance",
            tooltip: "THC metabolites clearing from adipose tissue and bloodstream",
            value: value.thc
          },
          {
            label: "Sleep Architecture",
            tooltip: "REM sleep architecture and natural dream cycles stabilizing",
            value: value.sleep
          },
          {
            label: "Cognitive Focus",
            tooltip: "CB1 receptor density, memory, and daily focus normalizing",
            value: value.focus
          },
          {
            label: "Overall Recovery",
            tooltip: "Combined neurological and metabolic recovery index",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: { type: StatsType.Opioids } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "Physical Stabilization",
            tooltip: "Acute physical withdrawal symptoms subsiding and vitals stabilizing",
            value: value.physical
          },
          {
            label: "Sleep Regulation",
            tooltip: "Circadian rhythm and autonomic nervous system regulation",
            value: value.sleep
          },
          {
            label: "Mood & Endorphins",
            tooltip: "Natural endorphin production and emotional baseline restoring",
            value: value.mood
          },
          {
            label: "Overall Recovery",
            tooltip: "Combined physical and neurochemical recovery index",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: { type: StatsType.Sedatives } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "Withdrawal Stabilization",
            tooltip: "Central nervous system hyperexcitability subsiding",
            value: value.withdrawal
          },
          {
            label: "Sleep Restoration",
            tooltip: "Deep restorative sleep cycles returning without sedation",
            value: value.sleep
          },
          {
            label: "Anxiety & GABA Balance",
            tooltip: "GABA receptor sensitivity and calm baseline re-establishing",
            value: value.anxiety
          },
          {
            label: "Overall Recovery",
            tooltip: "Combined neurological and sleep recovery index",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: { type: StatsType.Smoking } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "Oxygenation & Circulation",
            tooltip: "Carbon monoxide clearance, nicotine detox, and taste/smell repair",
            value: value.oxygenation
          },
          {
            label: "Lung & Cilia Function",
            tooltip: "Bronchial relaxation, lung cilia regrowth, and reduced coughing",
            value: value.lungFunction
          },
          {
            label: "Heart & Vascular Risk Reduction",
            tooltip: "Long-term coronary heart disease and stroke risk reduction",
            value: value.longTerm
          },
          {
            label: "Overall Respiratory Recovery",
            tooltip: "Composite recovery score across oxygenation, lung cilia, and cardiovascular risk",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: { type: StatsType.Stimulants } }, ({ value }) => (
      <HealthBars
        items={[
          {
            label: "Cardiovascular Relief",
            tooltip: "Resting heart rate, blood pressure, and cardiac strain easing",
            value: value.cardiovascular
          },
          {
            label: "Sleep & Energy",
            tooltip: "Natural energy cycles and sleep debt normalizing",
            value: value.sleep
          },
          {
            label: "Dopamine Recovery",
            tooltip: "Dopamine transporter density and motivation pathways healing",
            value: value.dopamine
          },
          {
            label: "Overall Recovery",
            tooltip: "Combined cardiovascular and neurochemical recovery index",
            value: value.overall
          }
        ]}
      />
    ))
    .with({ value: P.optional(undefined) }, () => <Text fs="italic">Your recovery begins today…</Text>)
    .exhaustive()

  const isHealthBars = typeof stat.value === "object" // not undefined | number

  return (
    <Paper h="100%">
      <Group align="flex-start" wrap="nowrap">
        <ThemeIcon bg={stat.bg} size={36}>
          <Icon size={24} />
        </ThemeIcon>
        <Stack miw={0} w="100%">
          <Text c="var(--text-secondary)" fw="bold" lts={1} size="xs">
            {stat.label.toUpperCase()}
          </Text>
          {isHealthBars ? (
            <Box c={stat.color}>{statValue}</Box>
          ) : (
            <Title
              c={stat.color}
              style={{
                fontVariantNumeric: "tabular-nums"
              }}>
              {statValue}
            </Title>
          )}
        </Stack>
      </Group>
      {stat.value === undefined ? null : (
        <Box pt={16}>
          <Group gap={8} pl={{ base: "md", md: "xl" }} wrap="nowrap">
            <Tooltip disabled={stat.tooltip === undefined} label={stat.tooltip}>
              <IconInfoCircleFilled
                color="var(--text-secondary)"
                size={16}
                style={{ cursor: stat.tooltip === undefined ? undefined : "help" }}
              />
            </Tooltip>
            <Text c="var(--text-muted)" size="xxs">
              {stat.description}
            </Text>
          </Group>
        </Box>
      )}
    </Paper>
  )
}

const lineChartStyles: LineChartProps["styles"] = {
  tooltip: {
    backgroundColor: "var(--bg-primary)",
    borderColor: "var(--text-primary)"
  },
  tooltipItemData: {
    color: "var(--text-savings)"
  },
  tooltipItemName: {
    color: "var(--text-muted)"
  },
  tooltipLabel: {
    color: "var(--text-secondary)"
  }
}

const Stats = ({
  allSubstances,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: SharedProps): JSX.Element => {
  useMinutes() // trigger render every minute

  const isMobile = useMediaQuery("(max-width: 48em)")

  const now = dayjs()

  const startDate = getStartDate(selectedSubstance)

  const stats = calculateStats(startDate, selectedSubstance.showDecimals, now)

  const savings = calculateSavings({
    cost: selectedSubstance.cost,
    costType: selectedSubstance.costType,
    date: startDate,
    now
  })

  const { days } = stats

  const dailyCost = savings.day

  const total = round(savings.today)

  const costs: SelectDisplay[] = [
    {
      label: Per.Second,
      value: dailyCost / TIME.SECONDS_PER_DAY
    },
    {
      label: Per.Minute,
      value: dailyCost / TIME.MINUTES_PER_DAY
    },
    {
      label: Per.Hour,
      value: dailyCost / TIME.HOURS_PER_DAY
    },
    {
      label: Per.Day,
      value: dailyCost
    },
    {
      label: Per.Week,
      value: dailyCost * TIME.DAYS_PER_WEEK
    },
    {
      label: Per.Fortnight,
      value: dailyCost * TIME.DAYS_PER_FORTNIGHT
    },
    {
      label: Per.Month,
      value: dailyCost * TIME.DAYS_PER_MONTH
    },
    {
      label: Per.Year,
      value: dailyCost * TIME.DAYS_PER_YEAR
    }
  ]

  const scale = getDecimalScale(dailyCost)
  const formattedDailyCost =
    scale === DEFAULT_DECIMALS
      ? currencyFormatter.format(dailyCost)
      : new Intl.NumberFormat("en-US", {
          currency: "USD",
          maximumFractionDigits: scale,
          minimumFractionDigits: scale,
          style: "currency"
        }).format(dailyCost)

  const isCostShown = selectedSubstance.showCost === true

  const isHealthShown = selectedSubstance.statsType !== StatsType.None

  const numCards = 1 + Number(isCostShown) + Number(isHealthShown)

  const longestStreak = (): number => {
    const streak = getLongestStreak(selectedSubstance, now)

    const end = isDefined(streak.endDate) ? dayjs(streak.endDate) : now

    const diff = getDiff(streak.startDate, end)

    return Math.trunc(diff.asDays())
  }

  return (
    <Stack>
      <Substances
        allSubstances={allSubstances}
        selectedSubstance={selectedSubstance}
        setSelectedSubstance={setSelectedSubstance}
        substances={substances}
        user={user}
      />
      <SimpleGrid cols={{ base: 1, md: numCards }}>
        <Stat
          bg="var(--bg-days)"
          color="var(--text-days)"
          description={`Since ${dayjs(startDate).format(DATETIME_FORMAT_SHORT)}`}
          icon={IconCalendarEvent}
          label="Days Sober"
          tooltip={`Longest Streak: ${pluralize("Day", longestStreak(), true)}`}
          value={days}
        />
        {isCostShown && (
          <Stat
            bg="var(--bg-savings)"
            color="var(--text-savings)"
            description={`Based on ${formattedDailyCost} per Day`}
            icon={IconPigMoney}
            isMoney={true}
            label="Money Saved"
            tooltip="Calculated"
            value={total}
          />
        )}
        {isHealthShown && (
          <Stat
            bg="var(--bg-fortnights)"
            color="var(--text-fortnights)"
            description="Illustrative population-level estimates, not measured individual recovery or a clinical prediction."
            icon={IconRibbonHealth}
            label="Potential Health Gain"
            value={health(selectedSubstance.statsType, days)}
          />
        )}
      </SimpleGrid>
      {isCostShown && selectedSubstance.cost > 0 && (
        <Paper>
          <Stack gap="xl">
            <Group align="flex-start" gap="sm" wrap="nowrap">
              <ThemeIcon bg="var(--bg-savings)" size={36}>
                <IconChartLine size={24} />
              </ThemeIcon>
              <Stack miw={0}>
                <Title c="var(--text-secondary)">SAVINGS BREAKDOWN</Title>
                <Text c="var(--text-muted)" size="xs">
                  Estimated savings based on your selected frequency and amount
                </Text>
              </Stack>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }} p={16} spacing="xl">
              <LineChart
                curveType="monotone"
                data={chart(savings, days, isMobile)}
                dataKey="label"
                h={300}
                series={[{ color: "var(--text-savings)", label: "Savings", name: "savings" }]}
                styles={lineChartStyles}
                tickLine="x"
                valueFormatter={(value: number): string => currencyFormatter.format(value)}
                withPointLabels={true}
                xAxisProps={{
                  height: isMobile ? X_HEIGHT_MOBILE : X_HEIGHT,
                  interval: isMobile ? 1 : 0,
                  tickMargin: 8,
                  tick: {
                    angle: isMobile ? 0 : X_ANGLE,
                    fill: "var(--text-muted)",
                    fontSize: 12,
                    textAnchor: isMobile ? "middle" : "end"
                  }
                }}
                yAxisProps={{
                  tickFormatter: (value: number): string => (value === 0 ? "" : currencyFormatter.format(value))
                }}
              />
              <Box pl={{ base: 0, sm: "xl" }}>
                <Paper>
                  <SimpleGrid cols={1} spacing={0}>
                    {costs.map(
                      (interval: SelectDisplay, index: number): JSX.Element => (
                        <Group
                          bg={index % 2 === 1 ? "var(--bg-secondary)" : undefined}
                          justify="space-between"
                          key={interval.label}
                          px="sm"
                          py="xs"
                          w="100%"
                          wrap="nowrap">
                          <Text c="var(--text-secondary)" size="sm" style={{ whiteSpace: "nowrap" }}>
                            {interval.label}
                          </Text>
                          <NumberFormatter
                            decimalScale={getDecimalScale(interval.value)}
                            fixedDecimalScale={true}
                            prefix="$"
                            thousandSeparator={true}
                            value={interval.value}
                          />
                        </Group>
                      )
                    )}
                  </SimpleGrid>
                </Paper>
              </Box>
            </SimpleGrid>
          </Stack>
        </Paper>
      )}
    </Stack>
  )
}

export { Stats }
