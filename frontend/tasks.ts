import { exit } from "node:process"

import { $, argv, stdout, write } from "bun"

import { error } from "@postfmly/logger"
import { type Optional, type ValueOf } from "@postfmly/types"

import { type Ansis, bgRed, bold, cyan, green, red, underline, white, yellow } from "ansis"
import { defineCommand, type ParsedArgs, runMain } from "citty"
import { heading, horizontalRule, image, joinBlocks } from "ts-markdown-builder"

import { dependencies, devDependencies } from "./package.json" with { type: "json" }

const cmdArgs = {
  "skip-clear": { default: false, description: "Skip console clear", type: "boolean" },
  "skip-tests": { default: false, description: "Skip tests", type: "boolean" }
} as const

// #region Build

const build = defineCommand({
  args: cmdArgs,
  meta: { description: "Lint, test, and build Docker container", name: "build" },
  async run({ args }: { args: ParsedArgs<typeof cmdArgs> }): Promise<void> {
    if (!args["skip-clear"]) {
      console.clear()
    }

    console.info(`✨ ${underline.bold.red("FRONTEND BUILD")}\n`)

    write(stdout, yellow("🛠️  Installing dependencies… "))
    await $`bun ci --silent`
    console.info(cyan("Complete\n"))

    console.info(yellow("🔍 Linting…\n"))
    await $`bun lint:ci`

    if (args["skip-tests"]) {
      console.info(yellow("\n🧪 Skipping tests"))
    } else {
      console.info(yellow("\n🧪 Testing…\n"))
      await $`bun run test`.env({}) // clear env
    }

    console.info(yellow("\n📦 Building…\n"))
    await $`./Dockerfile`

    console.info(bold.green("\n✔️  Done!"))
  }
})

// #endregion Build

// #region Docs

const RE_SEMVER = /[\^~]?(?<version>\d+\.\d+\.\d+)/v

const docs = defineCommand({
  args: cmdArgs,
  meta: { description: "Build README.md", name: "docs" },
  async run({ args }: { args: ParsedArgs<typeof cmdArgs> }): Promise<void> {
    const hasSkipTests = args["skip-tests"]

    const COVERAGE_FILE = "tests/coverage/lcov.info"

    const deps: Record<string, string> = {
      ...dependencies,
      ...devDependencies
    }

    const UNKNOWN = "❓"

    const getVersion = (s: string): string => RE_SEMVER.exec(deps[s] ?? "")?.groups?.["version"] ?? UNKNOWN

    interface Package {
      name: string
      slug?: string
      version: string
    }

    const packages: Readonly<Package[]> = [
      { name: "Bun", slug: "bun", version: (await $`bun -v`.text()).trim() },
      { name: "DiceBear", slug: "dicebear", version: getVersion("@dicebear/core") },
      { name: "Faker", slug: "faker", version: getVersion("@faker-js/faker") },
      { name: "Mantine", slug: "mantine", version: getVersion("@mantine/core") },
      { name: "React", slug: "react", version: getVersion("react") },
      { name: "SWR", slug: "swr", version: getVersion("swr") },
      { name: "Tabler Icons", version: getVersion("@tabler/icons-react") },
      { name: "Testing Library", slug: "testinglibrary", version: getVersion("@testing-library/react") },
      { name: "Valibot", version: getVersion("valibot") },
      { name: "Vite", slug: "vite", version: getVersion("vite") },
      { name: "Zustand", version: getVersion("zustand") }
    ]

    if (!args["skip-clear"]) {
      console.clear()
    }

    console.info(`✨ ${underline.bold.red("FRONTEND DOCS")}\n`)

    console.info("📦 Packages:\n")

    const maxLen = Math.max(...packages.map((p: Package): number => p.name.length))
    const padding = 2
    for (const p of packages) {
      console.info(` • ${white(p.name.padEnd(maxLen + padding))}${cyan(p.version)}`)
    }

    if (hasSkipTests) {
      console.info(yellow("\n⏭️  Skipping tests…"))
    } else {
      console.info(yellow("\n🧪 Running tests…\n"))

      await $`bun test:coverage:silent`.env({}) // clear env
    }

    let coverage = "0"
    const lcovFile = Bun.file(COVERAGE_FILE)
    if (await lcovFile.exists()) {
      coverage = Number((await $`bun lcov-total ${COVERAGE_FILE}`.text()).trim()).toFixed(2)
    }
    const THRESHOLD = 50
    const isAboveThreshold = Number(coverage) > THRESHOLD

    const clr: Ansis = isAboveThreshold ? green : red
    const cov: string = clr`${coverage}%`

    console.info(yellow(`\n☂️  ${hasSkipTests ? "Previous " : ""}Coverage: ${cov}`))

    console.info(yellow("\n🛠️  Creating README.md…\n"))

    const SPACES = " &nbsp;\n"

    const ColorType = {
      Error: "critical",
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
      image(
        `https://img.shields.io/badge/${encodeURIComponent(name)}-${value}-${color}?style=plastic&logo=${slug}`,
        name
      )

    const packageBadges = packages
      .map((p: Package): string => getBadge({ name: p.name, slug: p.slug, value: p.version }))
      .join(SPACES)

    const coverageBadge = getBadge({
      color: isAboveThreshold ? ColorType.Success : ColorType.Error,
      name: "Coverage",
      slug: "v8",
      value: `${coverage}%25`
    })

    const md = joinBlocks([
      heading(`${image("./public/sober.png", "Sᴏʙᴇᴙ Tᴙᴀᴄᴋᴇᴙ (Frontend)")}`),
      heading("Sobriety tracker <sup>_(Frontend)_</sup>", { level: 3 }),
      horizontalRule,
      packageBadges,
      coverageBadge
    ])

    await Bun.write("README.md", `${md}\n`)

    console.info(bold.green("✔️  Done!"))
  }
})

// #endregion Docs

// #region Main

const main = defineCommand({
  meta: { description: "Frontend tasks", name: "tasks" },
  subCommands: { build, docs }
})

const rawArgs = argv.slice(2)

const HELP = "--help"

const valid = new Set(Object.keys(main.subCommands ?? {}))

const cmd: Optional<string> = rawArgs[0]

if (cmd === undefined || (rawArgs.length === 1 && cmd === HELP)) {
  console.clear()
} else if (!valid.has(cmd)) {
  console.error(`${bgRed.bold.white(" Error ")} ${white("Unexpected argument(s):")} ${yellow(rawArgs.join(" "))}`)

  exit(2)
} else if (rawArgs.includes(HELP)) {
  console.clear()
}

runMain(main).catch(error)

// #endregion Main
