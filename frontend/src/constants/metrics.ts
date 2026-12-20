import { type ValueOf } from "@postfmly/types"

/** Metric Units */
const MetricUnit = {
  Days: "days",
  Fortnights: "fortnights",
  Hours: "hours",
  Minutes: "minutes",
  Months: "months",
  Seconds: "seconds",
  Weeks: "weeks",
  Years: "years"
} as const

/** Milestone type */
const MilestoneType = {
  Day: "1 Day",
  Fortnight: "1 Fortnight",
  Month: "1 Month",
  Months3: "3 Months",
  Months6: "6 Months",
  Week: "1 Week",
  Year: "1 Year",
  Years2: "2 Years",
  Years5: "5 Years"
} as const

/** Per X */
const Per = {
  Day: "Per Day",
  Fortnight: "Per Fortnight",
  Hour: "Per Hour",
  Minute: "Per Minute",
  Month: "Per Month",
  Second: "Per Second",
  Week: "Per Week",
  Year: "Per Year"
} as const

/** Stats type */
const StatsType = {
  Alcohol: 1,
  Cannabis: 2,
  None: 0,
  Opioids: 3,
  Sedatives: 4,
  Smoking: 5,
  Stimulants: 6
} as const

type StatsType = ValueOf<typeof StatsType>

export { MetricUnit, MilestoneType, Per, StatsType }
