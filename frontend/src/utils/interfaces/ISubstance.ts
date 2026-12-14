import { type Dayjs, default as dayjs } from "dayjs"
import { type InferOutput, nullish, strictObject, tupleWithRest } from "valibot"

import {
  BooleanSchema,
  CostSchema,
  CostType,
  CostTypeSchema,
  DateTimeSchema,
  IdSchema,
  NameSchema,
  StatsType,
  StatsTypeSchema
} from "../schemas.ts"

/** Validate an {@IStreak object} */
const StreakSchema = strictObject({
  endDate: nullish(DateTimeSchema), // API=null, UI=undefined
  startDate: DateTimeSchema
})

type StreakSchema = typeof StreakSchema

// * NOTE: leaving I prefix even though type
type IStreak = InferOutput<StreakSchema>

/** Validate an {@link ISubstance} object */
const SubstanceSchema = strictObject({
  cost: CostSchema,
  costType: CostTypeSchema,
  id: IdSchema,
  name: NameSchema,
  showCoin: BooleanSchema,
  showCost: BooleanSchema,
  showDecimals: BooleanSchema,
  showTime: BooleanSchema,
  statsType: StatsTypeSchema,
  streaks: tupleWithRest([StreakSchema], StreakSchema)
})

const getActiveStreak = (substance: ISubstance): IStreak =>
  substance.streaks.find((s: IStreak): boolean => !s.endDate) ?? substance.streaks[0]

const getStartDate = (substance: ISubstance): string => getActiveStreak(substance).startDate

const getLongestStreak = (substance: ISubstance, now: Dayjs = dayjs()): IStreak => {
  const getDuration = (streak: IStreak): number => Math.max(0, dayjs(streak.endDate ?? now).diff(streak.startDate))

  return substance.streaks.reduce(
    (longest: IStreak, current: IStreak): IStreak => (getDuration(current) > getDuration(longest) ? current : longest)
  )
}

type SubstanceSchema = typeof SubstanceSchema

// * NOTE: leaving I prefix even though type
type ISubstance = InferOutput<SubstanceSchema>

/**
 * Default SubstanceSchema values
 * @see {@link ISubstance}
 */
const defaultSubstance: Readonly<ISubstance> = {
  cost: 0,
  costType: CostType.Day,
  id: undefined,
  name: "",
  showCoin: false,
  showCost: false,
  showDecimals: false,
  showTime: true,
  statsType: StatsType.None,
  streaks: [
    {
      startDate: ""
    }
  ]
}

export { defaultSubstance, getLongestStreak, getStartDate, type IStreak, type ISubstance, SubstanceSchema }
