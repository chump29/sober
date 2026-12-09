import { type JSX, useMemo } from "react"

import { Box, Paper, Stack, Text, Title } from "@mantine/core"

import { default as GeoPattern } from "@fnet/geopattern"
import { MeshGradient } from "@mesh-gradient/react"

import { Page } from "../utils/index.ts"
import { type IBannerProps } from "../utils/interfaces/IBannerProps.ts"
import { getRandomColor } from "../utils/palette.ts"

const quotes: Record<Page, [string, string]> = {
  home: ["Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  milestones: ["Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  settings: ["Progress, Your Way", "Make this space your own."],
  stats: ["Progress, by the Numbers", "See how far you've come and what you've accomplished."]
}

// * NOTE: uses (new Date()).toString() by default
const pattern = (color: string): string => GeoPattern.generate(undefined, { color }).toDataUrl()

type fourColors = [string, string, string, string]
const FOUR = 4
const getFourColors = (): fourColors => {
  const colors = new Set<string>()
  while (colors.size < FOUR) {
    colors.add(getRandomColor())
  }
  const [c1 = "", c2 = "", c3 = "", c4 = ""] = colors
  return [c1, c2, c3, c4]
}

export const Banner = ({ page, useNew }: IBannerProps): JSX.Element => {
  const [title, subtitle] = quotes[page] ?? quotes[Page.Home]

  const bannerPattern = useMemo((): string => pattern(getRandomColor()), [])

  const colors = useMemo((): fourColors => getFourColors(), [])

  /*return (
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
  )*/

  return (
    <Paper
      bgp="center"
      bgsz="cover"
      data-testid="banner"
      mih={145}
      p={{ base: "lg", md: "xl" }}
      pos="relative"
      style={{
        "--banner-pattern": useNew ? undefined : bannerPattern,
        backgroundImage: useNew ? undefined : "var(--gradient-quote), var(--banner-pattern)",
        overflow: "hidden"
      }}>
      {useNew === true && (
        <>
          <MeshGradient
            options={{ colors }}
            style={{
              height: "100%",
              inset: 0,
              pointerEvents: "none",
              position: "absolute",
              width: "100%",
              zIndex: 0
            }}
          />
          <Box
            inset={0}
            pos="absolute"
            style={{
              backgroundImage: "var(--gradient-quote)",
              pointerEvents: "none",
              zIndex: 1
            }}
          />
        </>
      )}
      <Stack h="100%" justify="center" pos="relative" style={{ zIndex: 2 }}>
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
