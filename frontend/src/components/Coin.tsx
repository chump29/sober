import { type CSSProperties, type JSX, memo, useState } from "react"

import { IconCoins, IconX } from "@tabler/icons-react"

import { Box, Button, Group, Modal, Stack, Text, ThemeIcon, Tooltip } from "@mantine/core"

import { convertNumberToRoman, numeralValidation } from "cr-numeral"
import { default as Tilt } from "react-parallax-tilt"

import { type CoinProps } from "../types/shared.ts"

import "./Coin.css"

import { Pattern, vibrate } from "../constants/ui.ts"
import { pluralize } from "../utils/helpers.ts"

const coinBranchesStyle: CSSProperties = {
  textShadow: "var(--shadow-coin-branches)",
  transform: "translate(-50%, -50%)",
  zIndex: 2
}

const coinTextStyle: CSSProperties = {
  textShadow: "var(--shadow-coin-text)"
}

const coinTiltStyle: CSSProperties = {
  borderRadius: "50%",
  cursor: "pointer"
}

const coinWrapperStyle: CSSProperties = {
  borderRadius: "50%",
  userSelect: "none"
}

const AACoin = ({ numeral }: { numeral: string }): JSX.Element => {
  const [flipCount, setFlipCount] = useState<number>(0)

  const handleReFlip = (): void => {
    vibrate(Pattern.Short)

    setFlipCount((prev: number): number => prev + 1)
  }

  return (
    <Box
      aria-label="Flip Coin"
      className={flipCount === 0 ? "coin-flip" : "coin-flip coin-reflip"}
      key={flipCount}
      onClick={handleReFlip}
      role="button"
      style={coinWrapperStyle}
      tabIndex={0}>
      <Tilt
        className="coin-tilt"
        glareBorderRadius="50%"
        glareColor="#ffffff"
        glareEnable={true}
        glareMaxOpacity={0.55}
        glarePosition="all"
        perspective={1000}
        scale={1.03}
        style={coinTiltStyle}
        tiltMaxAngleX={18}
        tiltMaxAngleY={18}
        transitionSpeed={400}>
        <Box
          bd="5px solid var(--border-coin)"
          bdrs="50%"
          bg="var(--gradient-coin)"
          h={260}
          mx="auto"
          pos="relative"
          style={{ boxShadow: "var(--shadow-coin)" }}
          w={260}>
          <Box
            bd="2px solid var(--border-coin-burst)"
            bdrs="50%"
            bg="var(--gradient-coin-burst)"
            inset={10}
            pos="absolute"
          />
          <Box
            bd="2px solid var(--border-coin-ring)"
            bdrs="50%"
            inset={27}
            pos="absolute"
            style={{ boxShadow: "var(--shadow-coin-ring)" }}
          />
          <svg aria-labelledby="branchesTitle" height="100%" role="img" viewBox="0 0 260 260" width="100%">
            <title id="branchesTitle">Branches</title>
            <defs>
              <linearGradient id="coin-gold" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0%" stopColor="#fff4c5" />
                <stop offset="45%" stopColor="#c18b32" />
                <stop offset="100%" stopColor="#76501d" />
              </linearGradient>
              <g id="coin-leaf">
                <path d="M0 0c-8-5-13-19 0-27C13-19 8-5 0 0Z" fill="url(#coin-gold)" stroke="#946a28" strokeWidth="1" />
                <path d="M0-2v-22" opacity=".8" stroke="#f9e4a6" strokeWidth=".8" />
              </g>
            </defs>
            <path
              d="M105 190c-33-25-48-75-9-111"
              fill="none"
              stroke="url(#coin-gold)"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <path
              d="M155 190c33-25 48-75 9-111"
              fill="none"
              stroke="url(#coin-gold)"
              strokeLinecap="round"
              strokeWidth="3"
            />
            <use href="#coin-leaf" transform="rotate(-55 207.823 -2.905)" />
            <use href="#coin-leaf" transform="rotate(-65 153.087 12.567)" />
            <use href="#coin-leaf" transform="rotate(-75 113.845 14.887)" />
            <use href="#coin-leaf" transform="rotate(255 74.832 18.842)" />
            <use href="#coin-leaf" transform="rotate(230 63.22 16.783)" />
            <use href="#coin-leaf" transform="rotate(55 -77.823 246.823)" />
            <use href="#coin-leaf" transform="rotate(65 -23.087 216.626)" />
            <use href="#coin-leaf" transform="rotate(75 16.155 184.306)" />
            <use href="#coin-leaf" transform="rotate(105 55.168 118.594)" />
            <use href="#coin-leaf" transform="rotate(130 66.78 77.403)" />
            <path d="m130 187 5 8-5 7-5-7Z" fill="url(#coin-gold)" stroke="#946a28" strokeWidth="1" />
          </svg>
          <Box left="50%" pos="absolute" style={coinBranchesStyle} ta="center" top="50%">
            <Text
              c="var(--text-coin)"
              ff="Georgia, serif"
              fw={900}
              fz="clamp(1rem, 6vw, 3rem)"
              lts={2}
              style={coinTextStyle}>
              {numeral}
            </Text>
            <Text c="var(--text-coin-title)" fw={800} fz={9} lts={2}>
              RECOVERY
            </Text>
          </Box>
        </Box>
      </Tilt>
    </Box>
  )
}

const MAX_YEARS = 3999

const Coin = memo(({ close, months, open, isOpened, years }: CoinProps): JSX.Element => {
  const m = Math.trunc(months)
  const y = Math.trunc(years)

  const { label, value } =
    y > 0 ? { label: pluralize("Year", y), value: y } : { label: pluralize("Month", m), value: m }

  let numeral = ""
  if (value > 0 && value <= MAX_YEARS) {
    const roman = convertNumberToRoman(value)

    if (typeof roman === "string") {
      const validation = numeralValidation(roman)

      if (typeof validation === "object" && validation.isStrictValid === true) {
        numeral = roman
      }
    }
  }

  const handleOpen = (): void => {
    vibrate(Pattern.Medium)

    open()
  }

  return (
    <>
      <Modal onClose={close} opened={isOpened}>
        <Stack align="center">
          <Group justify="flex-end" w="100%">
            <Tooltip label="Close">
              <Button aria-label="Close" data-testid="close" onClick={close} p="xs" variant="transparent">
                <IconX size={20} />
              </Button>
            </Tooltip>
          </Group>
          <Text c="var(--text-primary)" fw="bolder" size="xxl" ta="center">
            AA Milestone Coin
          </Text>
          <AACoin numeral={numeral} />
          <Stack align="center" className="coin-text">
            <Text c="var(--accent-orange)" fw="bolder" size="xxl" ta="center">
              {label}
            </Text>
            <Stack align="center" c="var(--text-secondary)" maw={320}>
              <Text ta="center">Your commitment, strength, and perseverance brought you here.</Text>
              <Text c="var(--text-muted)" fs="italic" size="sm" ta="center">
                Keep moving forward, <b>one day at a time</b>.
              </Text>
            </Stack>
            <Box
              bg="var(--border-default)"
              h={1}
              style={{
                opacity: 0.7
              }}
              w="100%"
            />
            <Text c="var(--text-muted)" maw={320} size="xxs" ta="center">
              This is a personal recovery-tracking feature created by Sober Tracker. It is not affiliated with or
              endorsed by Alcoholics Anonymous and is not an official AA medallion or award.
            </Text>
          </Stack>
        </Stack>
      </Modal>
      <Group justify="center">
        <Tooltip label="Show AA Coin">
          <Button
            bg="var(--gradient-primary)"
            c="var(--text-dark)"
            // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
            className="btn-tactile"
            leftSection={
              <ThemeIcon bg="var(--bg-aa)" size={24}>
                <IconCoins size={12} />
              </ThemeIcon>
            }
            onClick={handleOpen}>
            Show AA Coin
          </Button>
        </Tooltip>
      </Group>
    </>
  )
})

export { Coin }
