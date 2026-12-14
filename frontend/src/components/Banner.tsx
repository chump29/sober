import { type CSSProperties, type JSX, useMemo } from "react"

import { Box, Paper, Stack, Text, Title } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { MeshGradient } from "@mesh-gradient/react"

import { Page } from "../utils/index.ts"
import { type IBannerProps } from "../utils/interfaces/IBannerProps.ts"
import { getRandomColor } from "../utils/palette.ts"

const quotes: Readonly<Record<Page, readonly [string, string]>> = {
  home: ["Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  milestones: ["Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  settings: ["Progress, Your Way", "Make this space your own."],
  stats: ["Progress, by the Numbers", "See how far you've come and what you've accomplished."]
}

type FourColors = [string, string, string, string]

const FOUR = 4
const MAX = 50

const getFourColors = (): FourColors => {
  const colors = new Set<string>()

  let attempts = 0
  while (colors.size < FOUR && attempts++ < MAX) {
    colors.add(getRandomColor())
  }

  const [c1 = "#ffffff", c2 = c1, c3 = c1, c4 = c1] = colors // narrow

  return [c1, c2, c3, c4]
}

interface IOptions {
  colors: FourColors
}

let cachedOptions: Nullable<IOptions> = null

const getOptions = (): IOptions => {
  cachedOptions ??= { colors: getFourColors() }

  return cachedOptions
}

const meshGradientStyle: CSSProperties = {
  height: "100%",
  inset: 0,
  pointerEvents: "none",
  position: "absolute",
  width: "100%",
  zIndex: 0
}

const boxStyle: CSSProperties = {
  backgroundImage: "var(--gradient-quote)",
  pointerEvents: "none",
  zIndex: 1
}

export const Banner = ({ page }: IBannerProps): JSX.Element => {
  const [title, subtitle] = quotes[page] ?? quotes[Page.Home]

  const options = useMemo((): IOptions => getOptions(), [])

  return (
    <Paper
      bgp="center"
      bgsz="cover"
      data-testid="banner"
      mih={145}
      p={{ base: "lg", md: "xl" }}
      pos="relative"
      style={{
        overflow: "hidden"
      }}>
      <MeshGradient options={options} style={meshGradientStyle} />
      <Box inset={0} pos="absolute" style={boxStyle} />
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
