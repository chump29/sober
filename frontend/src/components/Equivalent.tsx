import { type CSSProperties, type JSX, useState } from "react"

import { IconCashDollar, IconInfoCircleFilled, IconRefresh } from "@tabler/icons-react"

import { ActionIcon, Group, Paper, Stack, Text, ThemeIcon, Title, Tooltip } from "@mantine/core"
import { useTimeout } from "@mantine/hooks"

import { type Optional } from "@postfmly/types"

import { useAutoAnimate } from "@formkit/auto-animate/react"
import { array, nonEmpty, pipe } from "valibot"

import { getRandomElement, narrowOrThrow } from "../utils/helpers.ts"
import { EquivalentSchema, type Equivalent as EquivalentType, validate } from "../utils/schemas.ts"
import { default as equivalentsFile } from "./equivalent.json" with { type: "json" }

import "./Equivalent.css"

const rawEquivalents = validate(equivalentsFile, pipe(array(EquivalentSchema), nonEmpty()))

const equivalents: Readonly<EquivalentType[]> = narrowOrThrow(rawEquivalents, "Invalid equivalent.json")

const cachedEquivalents = new Map<number, EquivalentType>()

const seenEquivalents = new Map<number, Set<string>>()

const fractionFormatter = new Intl.NumberFormat("en-US", {
  maximumSignificantDigits: 2
})

const formatEquivalent = (total: number, equiv: EquivalentType): string => {
  const rawCount = total / equiv.cost

  if (rawCount < 1) {
    const formattedCount = fractionFormatter.format(rawCount)

    return `${formattedCount} of a ${equiv.name}`
  }

  const count = Math.floor(rawCount)

  const item = count === 1 ? equiv.name : (equiv.plural ?? `${equiv.name}s`)

  return `${count.toLocaleString()} ${item}`
}

const pickEquivalent = (substanceId: number, total: number, current?: EquivalentType): EquivalentType => {
  const eligible = equivalents.filter(
    (equiv: EquivalentType): boolean => total >= equiv.cost || (total > 0 && equiv.includeFraction)
  )

  let seen = seenEquivalents.get(substanceId)

  if (seen === undefined) {
    seen = new Set<string>()

    seenEquivalents.set(substanceId, seen)
  }

  let unseen = eligible.filter((equiv: EquivalentType): boolean => !seen.has(equiv.name))

  if (unseen.length === 0) {
    seen.clear()

    unseen = eligible.filter((equiv: EquivalentType): boolean => equiv.name !== current?.name)
  }

  const picked = narrowOrThrow(getRandomElement(unseen.length > 0 ? unseen : eligible))

  seen.add(picked.name)

  return picked
}

const iconStyle: CSSProperties = { cursor: "help", flexShrink: 0 }

const REROLL_COOLDOWN_MS = 500

interface EquivalentProps {
  substanceId: Optional<number>
  total: number
}

const Equivalent = ({ substanceId, total }: EquivalentProps): JSX.Element => {
  const [parent] = useAutoAnimate()

  const [isCoolingDown, setIsCoolingDown] = useState<boolean>(false)

  const [spinCount, setSpinCount] = useState<number>(0)

  const [selectedEquivalent, setSelectedEquivalent] = useState<EquivalentType>((): EquivalentType => {
    const id = narrowOrThrow(substanceId)

    const cached = cachedEquivalents.get(id)

    if (cached !== undefined) {
      return cached
    }

    const picked = pickEquivalent(id, total)

    cachedEquivalents.set(id, picked)

    return picked
  })

  const { start: startCooldown } = useTimeout((): void => {
    setIsCoolingDown(false)
  }, REROLL_COOLDOWN_MS)

  const handleReroll = (): void => {
    const id = narrowOrThrow(substanceId, "Invalid substance ID")

    const next = pickEquivalent(id, total, selectedEquivalent)

    cachedEquivalents.set(id, next)

    setIsCoolingDown(true)

    startCooldown()

    setSpinCount((prev: number): number => prev + 1)

    setSelectedEquivalent(next)
  }

  const rerollLabel = "Show another equivalency"

  return (
    <Paper>
      <Stack gap="xs" mb={10}>
        <Group align="flex-start" justify="space-between" wrap="nowrap">
          <Group align="flex-start" gap="sm" wrap="nowrap">
            <ThemeIcon bg="var(--bg-savings)" size={36}>
              <IconCashDollar size={24} />
            </ThemeIcon>
            <Stack miw={0}>
              <Title c="var(--text-secondary)">EQUIVALENT COST</Title>
              <Text c="var(--text-muted)" size="xs">
                What your savings could purchase
              </Text>
            </Stack>
          </Group>
          <Tooltip disabled={isCoolingDown} label={rerollLabel}>
            <ActionIcon
              aria-label={rerollLabel}
              c="var(--accent-lime)"
              disabled={isCoolingDown}
              onClick={handleReroll}
              variant="subtle">
              <IconRefresh className={spinCount > 0 ? "reroll-spin" : undefined} key={spinCount} size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Stack gap="xs" justify="flex-start" pt={4} px="xs" ref={parent}>
          <Text c="var(--accent-lime)" fw={600} ta="center">
            You could {selectedEquivalent.verb ?? "buy"} {formatEquivalent(total, selectedEquivalent)}.
          </Text>
          {selectedEquivalent.comment !== undefined && (
            <Group gap="xs" justify="center" pt={16} w="100%" wrap="nowrap">
              <Tooltip label="Calculated">
                <IconInfoCircleFilled color="var(--text-secondary)" size={16} style={iconStyle} />
              </Tooltip>
              <Text c="var(--text-muted)" size="xxs" ta="center">
                Based on {selectedEquivalent.comment}
              </Text>
            </Group>
          )}
        </Stack>
      </Stack>
    </Paper>
  )
}

export { Equivalent }
