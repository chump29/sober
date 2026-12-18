import { type TablerIcon } from "@tabler/icons-react"

import { type Prettify } from "@postfmly/types"

import { type Dayjs } from "dayjs"

import { type DisplayStats } from "../utils/displayStore.ts"
import { type SelectOption } from "./ui.ts"

interface Cost {
  cost: number
  costPer: number
  costType: string
}

interface Metric {
  icon: TablerIcon
  label: keyof DisplayStats
}

type MilestoneDefinition =
  | {
      days: number
      label: string
      months?: never
    }
  | {
      days?: never
      label: string
      months: number
    }

type Milestone = Prettify<
  MilestoneDefinition & {
    completed: boolean
    targetDate: Dayjs
  }
>

interface MilestoneReached extends SelectOption {
  date: Dayjs
}

interface Savings {
  day: number
  month: number
  months2: number
  months3: number
  months6: number
  next: number
  today: number
  week: number
  year: number
}

interface Chart {
  days: number
  label: string
  savings: number
}

export {
  type Chart,
  type Cost,
  type Metric,
  type Milestone,
  type MilestoneDefinition,
  type MilestoneReached,
  type Savings
}
