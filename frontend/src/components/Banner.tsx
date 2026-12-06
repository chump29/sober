import { type JSX, useMemo } from "react"

import { Paper, Stack, Text, Title } from "@mantine/core"

import { default as GeoPattern } from "@fnet/geopattern"

import { Page } from "../utils/index.ts"
import { type IBannerProps } from "../utils/interfaces/IBannerProps.ts"
import { getRandomColor } from "../utils/palette.ts"

// * NOTE: uses (new Date()).toString() by default
const pattern = (color: string): string => GeoPattern.generate(undefined, { color }).toDataUrl()

const quotes: Record<Page, [string, string]> = {
  home: ["Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  milestones: ["Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  settings: ["Progress, Your Way", "Make this space your own."],
  stats: ["Progress, by the Numbers", "See how far you've come and what you've accomplished."]
}

export const Banner = ({ page }: IBannerProps): JSX.Element => {
  const bannerPattern = useMemo((): string => pattern(getRandomColor()), [])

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
