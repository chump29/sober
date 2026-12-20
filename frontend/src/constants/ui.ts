import { type ValueOf } from "@postfmly/types"

/** Pages */
const Page = {
  Home: "home",
  Milestones: "milestones",
  Settings: "settings",
  Stats: "stats"
} as const

type Page = ValueOf<typeof Page>

/** Login modal mode */
const Mode = {
  Forgot: "forgot",
  Login: "login",
  Register: "register",
  Reset: "reset"
} as const

type Mode = ValueOf<typeof Mode>

/** Avatar type */
const AvatarType = {
  Glass: 0,
  Landscape: 1,
  Waves: 2
} as const

type AvatarType = ValueOf<typeof AvatarType>

/** Maximum number of substances allowed */
const MAX_SUBSTANCES = 5

/** Banner quotes */
const BANNER_QUOTES: Readonly<Record<Page, Readonly<[string, string]>>> = {
  home: ["Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  milestones: ["Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  settings: ["Progress, Your Way", "Make this space your own."],
  stats: ["Progress, by the Numbers", "See how far you've come and what you've accomplished."]
}

export { AvatarType, BANNER_QUOTES, MAX_SUBSTANCES, Mode, Page }
