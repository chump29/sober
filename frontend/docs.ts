import { parseArgs } from "node:util"

import { $ } from "bun"

import { type ValueOf } from "@postfmly/types"

import { heading, horizontalRule, image, italic, joinBlocks } from "ts-markdown-builder"

import { dependencies, devDependencies } from "./package.json" with { type: "json" }

const { values } = parseArgs({
  options: {
    "skip-tests": {
      default: false,
      short: "s",
      type: "boolean"
    }
  }
})

const isSkipTests: boolean = values["skip-tests"]

const COVERAGE_FILE = "tests/coverage/lcov.info"

const deps: Record<string, string> = {
  ...dependencies,
  ...devDependencies
}

const UNKNOWN = "❓"

const RE_SEMVER = /[\^~]?(?<version>\d+\.\d+\.\d+)/v

const getVersion = (s: string): string => RE_SEMVER.exec(deps[s] ?? "")?.groups?.["version"] ?? UNKNOWN

interface Package {
  name: string
  slug?: string
  version: string
}

const packages: Readonly<Package[]> = [
  { name: "Bun", slug: "bun", version: (await $`bun -v`.text()).trim() },
  { name: "DiceBear", slug: "dicebear", version: getVersion("@dicebear/core") },
  { name: "Envalid", version: getVersion("envalid") },
  { name: "Faker", slug: "faker", version: getVersion("@faker-js/faker") },
  { name: "Mantine", slug: "mantine", version: getVersion("@mantine/core") },
  { name: "React", slug: "react", version: getVersion("react") },
  { name: "SWR", slug: "swr", version: getVersion("swr") },
  { name: "Testing Library", slug: "testinglibrary", version: getVersion("@testing-library/react") },
  { name: "Valibot", version: getVersion("valibot") },
  { name: "Vite", slug: "vite", version: getVersion("vite") },
  { name: "Zustand", version: getVersion("zustand") }
]

console.clear()

console.info("✨ FRONTEND DOCS ✨\n")

console.info("📦 Packages:\n")

const max = Math.max(...packages.map((p: Package): number => p.name.length))
for (const p of packages) {
  console.info(` • ${p.name.padEnd(max + 2)}${p.version}`)
}

if (isSkipTests) {
  console.info("\n⏭️  Skipping tests…")
} else {
  console.info("\n🧪 Running tests…\n")

  await $`bun test:coverage:silent`.env({}) // clear env
}

let coverage = "0"
const lcovFile = Bun.file(COVERAGE_FILE)
if (await lcovFile.exists()) {
  coverage = Number((await $`bun lcov-total ${COVERAGE_FILE}`.text()).trim()).toFixed(2)
}

console.info(`\n☂️  ${isSkipTests ? "Previous " : ""}Coverage: ${coverage}%`)

console.info("\n🛠️  Creating README.md…\n")

const SPACES = " &nbsp;\n"

const ColorType = {
  Informational: "informational",
  Success: "success"
} as const

type ColorType = ValueOf<typeof ColorType>

interface Badge {
  color?: ColorType
  name: string
  slug?: string
  value: string
}

const getBadge = ({ color = ColorType.Informational, name, slug = "", value }: Readonly<Badge>): string =>
  image(`https://img.shields.io/badge/${encodeURIComponent(name)}-${value}-${color}?style=plastic&logo=${slug}`, name)

const packageBadges = packages
  .map((p: Package): string => getBadge({ name: p.name, slug: p.slug, value: p.version }))
  .join(SPACES)

const coverageBadge = getBadge({ color: ColorType.Success, name: "Coverage", slug: "v8", value: `${coverage}%25` })

const md = joinBlocks([
  heading(`${image("./public/sober.png", "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Frontend)")}`),
  heading(`Sobriety tracker <sup>${italic("(Frontend)")}</sup>`, { level: 3 }),
  horizontalRule,
  packageBadges,
  coverageBadge
])

await Bun.write("README.md", `${md}\n`)

console.info("✔️  Done!\n")
