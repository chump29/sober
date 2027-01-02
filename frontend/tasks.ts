import { basename } from "node:path"
import { exit } from "node:process"

import { $, argv, stdout, write } from "bun"

import { error } from "@postfmly/logger"
import { type Optional, type ValueOf } from "@postfmly/types"

import { type Ansis, bgRed, bold, cyan, green, red, underline, white, yellow } from "ansis"
import { defineCommand, type ParsedArgs, runMain } from "citty"
import { image, joinBlocks } from "ts-markdown-builder"

import { dependencies, devDependencies, version } from "./package.json" with { type: "json" }
import { EMPTY } from "./src/constants/shared.ts"
import { env } from "./src/env.ts"

const cmdArgs = {
  "skip-clear": { default: false, description: "Skip console clear", type: "boolean" },
  "skip-tests": { default: false, description: "Skip tests", type: "boolean" }
} as const

const showTitle = (s: string): void => {
  const title = underline.bold.red(`FRONTEND ${s.toUpperCase()}`)

  console.info(`✨ ${title}\n`)
}

const Name = {
  Build: "build",
  Changes: "changes",
  Docs: "docs",
  Tasks: "tasks"
} as const

// #region Build

const build = defineCommand({
  args: cmdArgs,
  meta: { description: "Lint, test, and build Docker container", name: Name.Build },
  async run({ args }: { args: ParsedArgs<typeof cmdArgs> }): Promise<void> {
    if (!args["skip-clear"]) {
      console.clear()
    }

    showTitle(Name.Build)

    write(stdout, yellow("🛠️  Installing dependencies… "))
    await $`bun ci --silent`
    console.info(cyan("Complete\n"))

    console.info(yellow("🔍 Linting…\n"))
    await $`bun lint:ci`

    if (args["skip-tests"]) {
      console.info(yellow("\n🧪 Skipping tests…"))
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

const RE_SVG_CLOSE = /<\/svg>\s*$/v

const generateBanner = async (): Promise<void> => {
  const BANNER_FILE = "public/sober-banner.svg"

  const bannerFile = Bun.file("public/sober.svg")

  if (await bannerFile.exists()) {
    console.info(yellow(`⏭️  Skipping ${basename(BANNER_FILE)}…\n`))

    return
  }

  console.info(yellow(`🖼️  Generating ${basename(BANNER_FILE)}…\n`))

  const logoFile = await bannerFile.text()

  const BANNER_WHITE = "#f3f7ff" // var(--text-primary)
  const BANNER_RED = "#ff3867" // var(--accent-red)

  const [first, rest] = env.getTitle()

  const banner = logoFile.replace('viewBox="0 0 512 512"', 'viewBox="0 0 2680 512" width="440" height="84"').replace(
    RE_SVG_CLOSE,
    `  <text
    x="590"
    y="355"
    font-family="Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
    font-size="265"
    font-weight="800"
    letter-spacing="4"
  >
    <tspan fill="${BANNER_WHITE}">${first}</tspan>
    <tspan fill="${BANNER_RED}" dx="12">${rest}</tspan>
  </text>
</svg>`
  )

  await Bun.write(BANNER_FILE, banner)
}

const START_BADGES_TAG = "<!-- BADGES:START -->"
const END_BADGES_TAG = "<!-- BADGES:END -->"

const RE_BADGES = new RegExp(`${START_BADGES_TAG}.*?${END_BADGES_TAG}`, "sv")
const RE_SEMVER = /(?<version>\d+\.\d+\.\d+)/v

const docs = defineCommand({
  args: cmdArgs,
  meta: { description: "Build README.md", name: Name.Docs },
  async run({ args }: { args: ParsedArgs<typeof cmdArgs> }): Promise<void> {
    const hasSkipTests = args["skip-tests"]

    if (!args["skip-clear"]) {
      console.clear()
    }

    showTitle(Name.Docs)

    await generateBanner()

    const deps: Record<string, string> = {
      ...dependencies,
      ...devDependencies
    }

    const UNKNOWN = "❓"

    const getVersion = (s: string): string => {
      const target = s in deps ? deps[s] : s

      return RE_SEMVER.exec(target ?? EMPTY)?.groups?.["version"] ?? UNKNOWN
    }

    interface Package {
      name: string
      slug?: string
      version: string
    }

    const packages: Readonly<Package[]> = [
      { name: "Bun", slug: "bun", version: (await $`bun --version`.text()).trim() },
      { name: "Biome", slug: "biome", version: getVersion((await $`bun biome --version`.quiet()).text().trim()) },
      {
        name: "Docker",
        slug: "docker",
        version: (await $`docker version --format '{{.Server.Version}}'`.quiet()).text().trim()
      },
      { name: "Mantine", slug: "mantine", version: getVersion("@mantine/core") },
      { name: "Nginx", slug: "nginx", version: "alpine" },
      { name: "React", slug: "react", version: getVersion("react") },
      { name: "SWR", slug: "swr", version: getVersion("swr") },
      {
        name: "TypeScript",
        slug: "typescript",
        version: getVersion((await $`bun tsc --version`.quiet()).text().trim())
      },
      { name: "Valibot", version: getVersion("valibot") },
      { name: "Vite", slug: "vite", version: getVersion("vite") },
      { name: "Zustand", version: getVersion("zustand") }
    ]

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

      await $`bun test:coverage`.env({}) // clear env
    }

    const coverage = (await $`bun test:coverage:total`.text()).trim()

    const THRESHOLD = 50
    const isAboveThreshold = Number(coverage) > THRESHOLD

    const clr: Ansis = isAboveThreshold ? green : red

    const cov: string = clr(`${coverage}%`)

    console.info(yellow(`\n☂️  ${hasSkipTests ? "Previous " : EMPTY}Coverage: ${cov}`))

    const README_FILE = "README.md"

    console.info(yellow(`\n🛠️  Creating ${README_FILE}…\n`))

    const SPACE = " &nbsp;\n"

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

    const getBadge = ({ color = ColorType.Informational, name, slug = EMPTY, value }: Readonly<Badge>): string => {
      const logo = slug === EMPTY ? slug : `&logo=${slug}`

      return image(
        `https://img.shields.io/badge/${encodeURIComponent(name)}-${value}-${color}?style=plastic${logo}`,
        name
      )
    }

    const licenseBadge =
      "![License](https://img.shields.io/github/license/chump29/sober?style=plastic&color=blueviolet&label=License&logo=gplv3)"

    const coverageBadge = getBadge({
      color: isAboveThreshold ? ColorType.Success : ColorType.Error,
      name: "Coverage",
      slug: "v8",
      value: `${coverage}%25`
    })

    const codeQLBadge = "![CodeQL](https://github.com/chump29/sober/workflows/CodeQL/badge.svg)"

    const cveScanBadge = "![CVE Scan](https://img.shields.io/badge/CVE%20Scan-Pass-success?style=plastic&logo=owasp)"

    const topBadges = [licenseBadge, coverageBadge, codeQLBadge, cveScanBadge].join(SPACE)

    const packageBadges = packages
      .map((p: Package): string => getBadge({ name: p.name, slug: p.slug, value: p.version }))
      .join(SPACE)

    const badges = joinBlocks([topBadges, packageBadges])

    const readme = await Bun.file(README_FILE).text()

    const final = readme.replace(RE_BADGES, (): string => `${START_BADGES_TAG}\n${badges}\n${END_BADGES_TAG}`).trimEnd()

    await Bun.write(README_FILE, `${final}\n`)

    console.info(bold.green("✔️  Done!"))
  }
})

// #endregion Docs

// #region Changelog

const CHANGELOG_FILE = "CHANGELOG.md"

const START_CHANGES_TAG = "<!-- CHANGES:START -->"
const END_CHANGES_TAG = "<!-- CHANGES:END -->"
const RE_CHANGES = new RegExp(`${START_CHANGES_TAG}.*?${END_CHANGES_TAG}`, "sv")

const changes = defineCommand({
  meta: { description: "Build CHANGELOG.md", name: Name.Changes },
  async run(): Promise<void> {
    showTitle(Name.Changes)

    console.info(yellow(`🛠️  Creating ${CHANGELOG_FILE}…\n`))

    const changelog = await Bun.file(CHANGELOG_FILE).text()

    const v = `## [${version}] - ${new Date().toLocaleDateString("en-CA")}\n` // * NOTE: Biome prefers a newline here

    const final = changelog
      .replace(RE_CHANGES, (): string => `${START_CHANGES_TAG}\n${v}\n${END_CHANGES_TAG}`)
      .trimEnd()

    await Bun.write(CHANGELOG_FILE, `${final}\n`)

    console.info(bold.green("✔️  Done!"))
  }
})

// #endregion Changelog

// #region Main

const HELP = new Set(["--help", "-h"])

const main = defineCommand({
  meta: { description: "Frontend tasks", name: Name.Tasks },
  subCommands: { build, changes, docs }
})

const valid = new Set(Object.keys(main.subCommands ?? {}))

const rawArgs = argv.slice(2)

const cmd: Optional<string> = rawArgs[0]

const isHelp = cmd === undefined || HELP.has(cmd)

const isCommand = cmd !== undefined && valid.has(cmd)

const isEmpty = (s: string): boolean => s.trim().length === 0

const hasEmptyArg = rawArgs.some(isEmpty)

if (hasEmptyArg || !(isHelp || isCommand)) {
  const args = rawArgs.map((arg: string): string => (isEmpty(arg) ? JSON.stringify(arg) : arg)).join(" ")

  console.error(`${bgRed.bold.white(" Error ")} ${white("Unexpected argument(s):")} ${yellow(args)}`)

  exit(2)
}

if (isHelp || rawArgs.some((arg: string): boolean => HELP.has(arg))) {
  console.clear()
}

runMain(main).catch(error)

// #endregion Main
