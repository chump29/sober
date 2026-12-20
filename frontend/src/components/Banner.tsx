import { type CSSProperties, type JSX, useMemo } from "react"

import { Box, Paper, Stack, Text, Title } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { MeshGradient } from "@mesh-gradient/react"

import { BANNER_QUOTES, Page } from "../constants/ui.ts"
import { getRandomColor } from "../utils/palette.ts"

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

interface Options {
  colors: FourColors
}

let cachedOptions: Nullable<Options> = null

const getOptions = (): Options => {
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

interface BannerProps {
  page: Page
}

const Banner = ({ page }: BannerProps): JSX.Element => {
  const [title, subtitle] = BANNER_QUOTES[page] ?? BANNER_QUOTES[Page.Home]

  const options = useMemo((): Options => getOptions(), [])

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

export { Banner }
