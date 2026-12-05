/// <reference types="vite/client" />

import { type JSX, useMemo, useState } from "react"

import { IconQuote, IconX } from "@tabler/icons-react"

import { ActionIcon, Button, Center, Collapse, Group, Paper, Stack, Text, Tooltip } from "@mantine/core"
import { useDisclosure } from "@mantine/hooks"

import { type Optional } from "@postfmly/types"

import { inferSchema, initParser } from "udsv"
import { array } from "valibot"

import { getRandomElement, validate } from "../utils/index.ts"
import { type IQuote, QuoteSchema } from "../utils/schemas.ts"
import { default as csvFile } from "./quotes.csv?raw"

const getQuotes = (): readonly IQuote[] => {
  const csv = csvFile.trim()

  if (csv.length === 0) {
    return []
  }

  const parser = initParser(inferSchema(csv))

  const quotes = parser.stringObjs(csv)

  return validate(quotes, array(QuoteSchema)) ?? []
}

const quotes = getQuotes()

export const Quote = (): JSX.Element => {
  const [dismissed, setDismissed] = useState<boolean>(false)

  const [expanded, { toggle }] = useDisclosure(false)

  const quote = useMemo((): Optional<IQuote> => getRandomElement(quotes), [])

  const isHidden = dismissed || quote === undefined

  const label = expanded ? "Hide" : "Show"

  return (
    <Paper hidden={isHidden} mt="auto" pos="relative" w="100%">
      <Tooltip label="Dismiss Quote">
        <ActionIcon
          aria-label="Dismiss Quote"
          c="var(--text-muted)"
          onClick={(): void => setDismissed(true)}
          pos="absolute"
          size="sm"
          style={{
            right: "var(--mantine-spacing-sm)",
            top: expanded ? "var(--mantine-spacing-sm)" : "50%",
            transform: expanded ? undefined : "translateY(-50%)"
          }}
          variant="subtle">
          <IconX size={16} />
        </ActionIcon>
      </Tooltip>
      <Stack gap={expanded ? "md" : 0}>
        <Collapse expanded={expanded} transitionDuration={250} transitionTimingFunction="linear">
          <Center px="xl">
            <Stack gap="xs">
              <Text c="var(--text-primary)" fs="italic" fw="bold">
                “{quote?.quote}”
              </Text>
              <Group gap="xs" justify="flex-end">
                <Text c="var(--text-secondary)" size="xxs">
                  &ndash; {quote?.author}
                </Text>
              </Group>
            </Stack>
          </Center>
        </Collapse>
        <Center>
          <Tooltip label={`${label} Quote`}>
            <Button
              color="var(--accent-orange)"
              leftSection={<IconQuote size={16} />}
              onClick={toggle}
              size="xs"
              variant="outline">
              {label} Quote
            </Button>
          </Tooltip>
        </Center>
      </Stack>
    </Paper>
  )
}
