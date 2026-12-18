import { type SegmentedControlItem } from "@mantine/core"

import { CostType, StatsType, type Substance } from "../utils/schemas.ts"

interface SubstanceDisplay extends SegmentedControlItem {
  cost: number
  id: number
}

const defaultSubstance: Readonly<Substance> = {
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

export { defaultSubstance, type SubstanceDisplay }
