import { default as dayjs } from "dayjs"
import { type InferInput, strictObject } from "valibot"

import {
  BooleanSchema,
  CostSchema,
  CostType,
  CostTypeSchema,
  DATETIME_FORMAT,
  DateTimeSchema,
  IdSchema,
  NameSchema,
  StatsType,
  StatsTypeSchema
} from "../schemas.ts"

/** Validate an {@link ISubstance} object */
const SubstanceSchema = strictObject({
  cost: CostSchema,
  costType: CostTypeSchema,
  date: DateTimeSchema,
  id: IdSchema,
  name: NameSchema,
  showCoin: BooleanSchema,
  showCost: BooleanSchema,
  showDecimals: BooleanSchema,
  showTime: BooleanSchema,
  statsType: StatsTypeSchema
})

/** {@link SubstanceSchema} type */
type SubstanceSchema = typeof SubstanceSchema

/** Interface for {@link SubstanceSchema} */
type ISubstance = InferInput<SubstanceSchema>

/**
 * Default SubstanceSchema values
 * @see {@link ISubstance}
 */
const defaultSubstance: ISubstance = {
  cost: 0,
  costType: CostType.Day,
  date: dayjs().format(DATETIME_FORMAT),
  id: undefined,
  name: "",
  showCoin: false,
  showCost: false,
  showDecimals: false,
  showTime: true,
  statsType: StatsType.None
}

export { defaultSubstance, type ISubstance, SubstanceSchema }
