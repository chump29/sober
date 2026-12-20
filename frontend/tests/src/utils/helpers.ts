import { fakerEN_US as fake } from "@faker-js/faker"
import { type Dayjs, default as dayjs } from "dayjs"
import { titleCase } from "title-case"

import { StatsType } from "../../../src/constants/metrics.ts"
import { DATETIME_FORMAT } from "../../../src/constants/shared.ts"
import { CostType } from "../../../src/constants/substances.ts"
import { type SubstanceDisplay } from "../../../src/types/substances.ts"
import { getObjectValues } from "../../../src/utils/helpers.ts"
import { type Streak, type Substance } from "../../../src/utils/schemas.ts"

let nextId = 1

type Streaks = [Streak, Streak]

const getStreaks = (): Streaks => {
  const activeStart = fake.date.past({ years: 1 })

  const completedStart = fake.date.past({ refDate: activeStart, years: 2 })
  const completedEnd = fake.date.between({ from: completedStart, to: activeStart })

  return [
    {
      endDate: dayjs(completedEnd).format(DATETIME_FORMAT),
      startDate: dayjs(completedStart).format(DATETIME_FORMAT)
    },
    {
      startDate: dayjs(activeStart).format(DATETIME_FORMAT)
    }
  ] satisfies Streaks
}

const getSubstance = (options: Partial<Substance> = {}): Substance => ({
  cost: options.cost ?? Number(fake.commerce.price()),
  costType: options.costType ?? fake.helpers.arrayElement(getObjectValues(CostType)),
  id: options.id ?? nextId++,
  name: options.name ?? titleCase(fake.lorem.word()),
  showCoin: options.showCoin ?? fake.datatype.boolean(),
  showCost: options.showCost ?? fake.datatype.boolean(),
  showDecimals: options.showDecimals ?? fake.datatype.boolean(),
  showTime: options.showTime ?? fake.datatype.boolean(),
  statsType: options.statsType ?? fake.helpers.arrayElement(getObjectValues(StatsType)),
  streaks: options.streaks ?? getStreaks()
})

const toDisplay = (substance: Substance): SubstanceDisplay => ({
  cost: substance.cost,
  id: substance.id ?? 0,
  label: substance.name,
  value: substance.name
})

const HttpStatus = {
  CREATED: 201,
  IM_A_TEAPOT: 418,
  INTERNAL_SERVER_ERROR: 500,
  NOT_FOUND: 404,
  OK: 200
} as const

const getSubstanceStartingAt = (startDate: string | Dayjs, overrides: Partial<Substance> = {}): Substance =>
  getSubstance({
    streaks: [{ startDate: typeof startDate === "string" ? startDate : startDate.format(DATETIME_FORMAT) }],
    ...overrides
  })

export { getSubstance, getSubstanceStartingAt, HttpStatus, toDisplay }
