import { type JSX, useMemo } from "react"

import { Paper, Stack, Text, Title } from "@mantine/core"

import { default as GeoPattern } from "@fnet/geopattern"
import { colord, extend } from "colord"
import { default as oklch } from "colord/plugins/oklch"

import { getRandomElement, Page } from "../utils/index.ts"
import { type IBannerProps } from "../utils/interfaces/IBannerProps.ts"

extend([oklch])

// * NOTE: uses (new Date()).toString() by default
const pattern = (oklchColor: string): string =>
  GeoPattern.generate(undefined, { color: colord(oklchColor).toHex() }).toDataUrl()

// * NOTE: from theme.css
const palette = [
  "--accent-blue",
  "--accent-cyan",
  "--accent-green",
  "--accent-orange",
  "--accent-purple",
  "--accent-red"
] as const

const randomColor = getRandomElement(palette) ?? "--accent-blue"

const quotes: Record<Page, [string, string]> = {
  home: ["Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  milestones: ["Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  settings: ["Progress, Your Way", "Make this space your own."],
  stats: ["Progress, by the Numbers", "See how far you've come and what you've accomplished."]
}

export const Banner = ({ page }: IBannerProps): JSX.Element => {
  const bannerPattern = useMemo(
    (): string =>
      pattern(
        getComputedStyle(document.documentElement).getPropertyValue(randomColor).trim() ||
          "oklch(62.33% 0.2056 256.33deg)" // --accent-blue
      ),
    []
  )

  const [title, subtitle] = quotes[page] ?? quotes[Page.Home]

  return (
    <Paper
      bgp="center"
      bgsz="cover"
      data-testid="banner"
      mih={145}
      p={{
        base: "lg",
        md: "xl"
      }}
      pos="relative"
      style={{
        "--banner-pattern": bannerPattern,
        backgroundImage: "var(--gradient-quote), var(--banner-pattern)",
        overflow: "hidden"
      }}>
      <Stack h="100%" justify="center">
        <Title c="var(--text-primary)" size="clamp(1.5rem, 3vw, 2rem)">
          {title}
        </Title>
        <Text c="var(--text-secondary)" size="sm">
          {subtitle}
        </Text>
      </Stack>
    </Paper>
  )
}
