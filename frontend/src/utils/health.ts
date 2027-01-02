import { type Optional } from "@postfmly/types"

import { match } from "ts-pattern"

import { StatsType } from "../constants/metrics.ts"
import { FACTOR } from "../constants/shared.ts"
import { type Chart, type Savings } from "../types/metrics.ts"
import { type SelectDisplay } from "../types/ui.ts"
import { TIME } from "./calc.ts"
import { pluralize, round } from "./helpers.ts"

/*
 * Recovery percentages (K) are modeled using standard exponential saturation curves (1 − e⁻ᵏᵗ)
 * calibrated to clinical abstinence milestones from The Lancet (Wood et al., 2018), BMJ Open (Mehta et al., 2018),
 * NIAAA/PMC organ recovery reviews, CDC/American Cancer Society smoking cessation timelines, and NIDA/SAMHSA
 * withdrawal and neuroadaptation recovery guidelines.
 */

interface HealthMetric {
  k: number
  label: string
  tooltip: string
}

interface HealthItem extends SelectDisplay {
  tooltip: string
}

const METRICS: Record<Exclude<StatsType, typeof StatsType.None>, readonly HealthMetric[]> = {
  [StatsType.Alcohol]: [
    {
      k: 0.1,
      label: "Sleep & Metabolic Gain",
      tooltip: "Sleep architecture, hydration, and insulin sensitivity gains"
    },
    {
      k: 0.012,
      label: "Organ & Blood Pressure Gain",
      tooltip: "Blood pressure reduction and liver fat reversal"
    },
    {
      k: 0.0015,
      label: "Long Term Risk Reduction",
      tooltip: "Long-term chronic disease risk reduction"
    },
    {
      k: 0.0055,
      label: "Overall Physiological Recovery",
      tooltip: "Composite recovery score across sleep, organ health, and long-term risk reduction"
    }
  ],
  [StatsType.Cannabis]: [
    {
      k: 0.0693,
      label: "THC Clearance",
      tooltip: "THC metabolites clearing from adipose tissue and bloodstream"
    },
    {
      k: 0.0495,
      label: "Sleep Architecture",
      tooltip: "REM sleep architecture and natural dream cycles stabilizing"
    },
    {
      k: 0.0248,
      label: "Cognitive Focus",
      tooltip: "CB1 receptor density, memory, and daily focus normalizing"
    },
    {
      k: 0.0333,
      label: "Overall Recovery",
      tooltip: "Combined neurological and metabolic recovery index"
    }
  ],
  [StatsType.Opioids]: [
    {
      k: 0.1386,
      label: "Physical Stabilization",
      tooltip: "Acute physical withdrawal symptoms subsiding and vitals stabilizing"
    },
    {
      k: 0.033,
      label: "Sleep Regulation",
      tooltip: "Circadian rhythm and autonomic nervous system regulation"
    },
    {
      k: 0.0077,
      label: "Mood & Endorphins",
      tooltip: "Natural endorphin production and emotional baseline restoring"
    },
    {
      k: 0.0111,
      label: "Overall Recovery",
      tooltip: "Combined physical and neurochemical recovery index"
    }
  ],
  [StatsType.Sedatives]: [
    {
      k: 0.0495,
      label: "Withdrawal Stabilization",
      tooltip: "Central nervous system hyperexcitability subsiding"
    },
    {
      k: 0.0154,
      label: "Sleep Restoration",
      tooltip: "Deep restorative sleep cycles returning without sedation"
    },
    {
      k: 0.0058,
      label: "Anxiety & GABA Balance",
      tooltip: "GABA receptor sensitivity and calm baseline re-establishing"
    },
    {
      k: 0.0082,
      label: "Overall Recovery",
      tooltip: "Combined neurological and sleep recovery index"
    }
  ],
  [StatsType.Smoking]: [
    {
      k: 0.214,
      label: "Oxygenation & Circulation",
      tooltip: "Carbon monoxide clearance, nicotine detox, and taste/smell repair"
    },
    {
      k: 0.0111,
      label: "Lung & Cilia Function",
      tooltip: "Bronchial relaxation, lung cilia regrowth, and reduced coughing"
    },
    {
      k: 0.0019,
      label: "Heart & Vascular Risk Reduction",
      tooltip: "Long-term coronary heart disease and stroke risk reduction"
    },
    {
      k: 0.0052,
      label: "Overall Respiratory Recovery",
      tooltip: "Composite recovery score across oxygenation, lung cilia, and cardiovascular risk"
    }
  ],
  [StatsType.Stimulants]: [
    {
      k: 0.231,
      label: "Cardiovascular Relief",
      tooltip: "Resting heart rate, blood pressure, and cardiac strain easing"
    },
    {
      k: 0.0495,
      label: "Sleep & Energy",
      tooltip: "Natural energy cycles and sleep debt normalizing"
    },
    {
      k: 0.0058,
      label: "Dopamine Recovery",
      tooltip: "Dopamine transporter density and motivation pathways healing"
    },
    {
      k: 0.0082,
      label: "Overall Recovery",
      tooltip: "Combined cardiovascular and neurochemical recovery index"
    }
  ]
} as const

const recovery = (k: number, days: number): number => round(FACTOR * (1 - Math.exp(-k * days)))

const health = (type: StatsType, days: number): Optional<HealthItem[]> => {
  if (days === 0) {
    return undefined
  }

  return match(type)
    .returnType<Optional<HealthItem[]>>()
    .with(StatsType.None, () => undefined)
    .otherwise((activeType) =>
      METRICS[activeType].map(
        ({ k, label, tooltip }): HealthItem => ({
          label,
          tooltip,
          value: recovery(k, days)
        })
      )
    )
}

// * NOTE: not being exact
const DAYS_IN_MONTH = 30
const DAYS_IN_TWO_MONTHS = 60
const DAYS_IN_QUARTER = 90
const DAYS_IN_HALF_YEAR = 180
const DAYS_IN_YEAR = 365

const buildSavingsChart = (savings: Savings, days: number, isMobile: boolean): Chart[] => {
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
    { days, label: isMobile ? "Today" : `Today (${pluralize("Day", intDays)})`, savings: savings.today },
    { days: intDays + TIME.DAYS_PER_YEAR, label: isMobile ? "+1 Year" : "1 Year From Now", savings: savings.next }
  ].sort((a: Chart, b: Chart): number => a.days - b.days)
}

export { buildSavingsChart, type HealthItem, health }
