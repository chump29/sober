import { type SegmentedControlItem } from "@mantine/core"

import { StatsType } from "../constants/metrics.ts"
import { EMPTY } from "../constants/shared.ts"
import { CostType } from "../constants/substances.ts"
import { type Substance } from "../utils/schemas.ts"

interface SubstanceDisplay extends SegmentedControlItem {
  cost: number
  id: number
}

const defaultSubstance: Readonly<Substance> = {
  cost: 0,
  costType: CostType.Day,
  id: undefined,
  name: EMPTY,
  showCoin: false,
  showCost: false,
  showDecimals: false,
  showTime: true,
  statsType: StatsType.None,
  streaks: [
    {
      startDate: EMPTY
    }
  ]
}

export { defaultSubstance, type SubstanceDisplay }
