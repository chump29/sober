import { type ValueOf } from "@postfmly/types"

/** Cost type */
const CostType = {
  Day: 0,
  Month: 2,
  Week: 1,
  Year: 3
} as const

type CostType = ValueOf<typeof CostType>

export { CostType }
