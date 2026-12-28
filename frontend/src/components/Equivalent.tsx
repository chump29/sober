import { type JSX, useState } from "react"

import { IconCashDollar, IconInfoCircleFilled, IconRefresh } from "@tabler/icons-react"

import { ActionIcon, Group, Paper, Stack, Text, ThemeIcon, Title, Tooltip } from "@mantine/core"

import { type Optional } from "@postfmly/types"

import { array, nonEmpty, pipe } from "valibot"

import { getRandomElement, narrowOrThrow } from "../utils/helpers.ts"
import { EquivalentSchema, type Equivalent as EquivalentType, validate } from "../utils/schemas.ts"
import { default as equivalentsFile } from "./equivalent.json" with { type: "json" }

const rawEquivalents = validate(equivalentsFile, pipe(array(EquivalentSchema), nonEmpty()))

const equivalents: Readonly<EquivalentType[]> = narrowOrThrow(rawEquivalents, "Invalid equivalent.json")

const cachedEquivalents = new Map<number, EquivalentType>()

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

const pickEquivalent = (total: number, current?: EquivalentType): EquivalentType => {
  const eligible = equivalents.filter(
    (equiv: EquivalentType): boolean => total >= equiv.cost || (total > 0 && equiv.includeFraction)
  )

  const withoutCurrent = eligible.filter((equiv: EquivalentType): boolean => equiv.name !== current?.name)

  const pool = withoutCurrent.length > 0 ? withoutCurrent : eligible

  return narrowOrThrow(getRandomElement(pool))
}

interface EquivalentProps {
  substanceId: Optional<number>
  total: number
}

const Equivalent = ({ substanceId, total }: EquivalentProps): JSX.Element => {
  const [selectedEquivalent, setSelectedEquivalent] = useState<EquivalentType>((): EquivalentType => {
    const id = narrowOrThrow(substanceId)

    const cached = cachedEquivalents.get(id)

    if (cached !== undefined) {
      return cached
    }

    const picked = pickEquivalent(total)

    cachedEquivalents.set(id, picked)

    return picked
  })

  const handleReroll = (): void => {
    setSelectedEquivalent((prev: EquivalentType): EquivalentType => {
      const next = pickEquivalent(total, prev)

      cachedEquivalents.set(narrowOrThrow(substanceId, "Invalid substance ID"), next)

      return next
    })
  }

  const rerollLabel = "Show another equivalency"

  return (
    <Paper>
      <Stack mb={10}>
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
          <Tooltip label={rerollLabel}>
            <ActionIcon aria-label={rerollLabel} c="var(--text-savings)" onClick={handleReroll} variant="subtle">
              <IconRefresh size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Stack gap="xs" justify="center" mih={{ base: 72, sm: 52 }} px="xs">
          <Text c="var(--accent-lime)" fw={600} size="sm" ta="center">
            You could {selectedEquivalent.verb ?? "buy"} {formatEquivalent(total, selectedEquivalent)}.
          </Text>
          {selectedEquivalent.comment !== undefined && (
            <Group gap="xs" justify="center" wrap="nowrap">
              <Tooltip label="Calculated">
                <IconInfoCircleFilled color="var(--text-secondary)" size={16} style={{ cursor: "help" }} />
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
