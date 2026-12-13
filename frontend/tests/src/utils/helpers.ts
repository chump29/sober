import { fakerEN_US as fake } from "@faker-js/faker"
import { default as dayjs } from "dayjs"
import { titleCase } from "title-case"

import { type IStreak, type ISubstance } from "../../../src/utils/interfaces/ISubstance.ts"
import { type ISubstanceDisplay } from "../../../src/utils/interfaces/ISubstanceDisplay.ts"
import { CostType, DATETIME_FORMAT, StatsType } from "../../../src/utils/schemas.ts"

let nextId = 1

type Streaks = [IStreak, IStreak]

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

export const getSubstance = (options: Partial<ISubstance> = {}): ISubstance => ({
  cost: options.cost ?? Number(fake.commerce.price()),
  costType: options.costType ?? fake.helpers.enumValue(CostType),
  id: options.id ?? nextId++,
  name: options.name ?? titleCase(fake.lorem.word()),
  showCoin: options.showCoin ?? fake.datatype.boolean(),
  showCost: options.showCost ?? fake.datatype.boolean(),
  showDecimals: options.showDecimals ?? fake.datatype.boolean(),
  showTime: options.showTime ?? fake.datatype.boolean(),
  statsType: options.statsType ?? fake.helpers.enumValue(StatsType),
  streaks: options.streaks ?? getStreaks()
})

export const toDisplay = (substance: ISubstance): ISubstanceDisplay => ({
  cost: substance.cost,
  id: substance.id ?? 0,
  label: substance.name,
  value: substance.name
})

export const HttpStatus = {
  CREATED: 201,
  IM_A_TEAPOT: 418,
  INTERNAL_SERVER_ERROR: 500,
  NOT_FOUND: 404,
  OK: 200
} as const
