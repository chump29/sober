/// <reference types="vite/client" />

import { type CSSProperties, type JSX, useMemo, useState } from "react"

import { IconQuote, IconX } from "@tabler/icons-react"

import { ActionIcon, Button, Center, Collapse, Group, Paper, Stack, Text, Tooltip } from "@mantine/core"
import { useDisclosure } from "@mantine/hooks"

import { type Nullable, type Optional } from "@postfmly/types"

import { inferSchema, initParser } from "udsv"
import { array, nonEmpty, pipe } from "valibot"

import { getRandomElement, validate } from "../utils/index.ts"
import { QuoteSchema, type Quote as QuoteType } from "../utils/schemas.ts"
import { default as csvFile } from "./quotes.csv?raw"

const FALLBACK: QuoteType = {
  author: "Unknown",
  quote: "One day at a time."
}

const getQuotes = (): readonly QuoteType[] => {
  const csv = csvFile.trim()

  if (csv.length === 0) {
    return [FALLBACK]
  }

  const parser = initParser(inferSchema(csv))

  return validate(parser.stringObjs(csv), pipe(array(QuoteSchema), nonEmpty())) ?? [FALLBACK]
}

const quotes = getQuotes()

const expandedStyle: CSSProperties = {
  zIndex: 1
}

const collapsedStyle: CSSProperties = {
  transform: "translateY(-50%)",
  zIndex: 1
}

const Quote = (): Nullable<JSX.Element> => {
  const [dismissed, setDismissed] = useState<boolean>(false)

  const [expanded, { toggle }] = useDisclosure(false)

  const quote = useMemo((): Optional<QuoteType> => getRandomElement(quotes), [])

  if (dismissed || quote === undefined) {
    return null
  }

  const label = expanded ? "Hide" : "Show"

  return (
    <Paper mt="auto" pos="relative" w="100%">
      <Tooltip label="Dismiss Quote">
        <ActionIcon
          aria-label="Dismiss Quote"
          c="var(--text-muted)"
          onClick={(): void => setDismissed(true)}
          pos="absolute"
          right="var(--mantine-spacing-sm)"
          size="sm"
          style={expanded ? expandedStyle : collapsedStyle}
          top={expanded ? "var(--mantine-spacing-sm)" : "50%"}
          variant="subtle">
          <IconX size={16} />
        </ActionIcon>
      </Tooltip>
      <Stack gap={expanded ? "md" : 0}>
        <Collapse expanded={expanded} transitionDuration={250} transitionTimingFunction="linear">
          <Center px="xl">
            <Stack gap="xs">
              <Text c="var(--text-primary)" fs="italic" fw="bold">
                “{quote.quote}”
              </Text>
              <Group gap="xs" justify="flex-end">
                <Text c="var(--text-secondary)" size="xs">
                  &ndash; {quote.author}
                </Text>
              </Group>
            </Stack>
          </Center>
        </Collapse>
        <Center>
          <Tooltip label={`${label} Quote`}>
            <Button
              color="var(--accent-lime)"
              leftSection={<IconQuote size={12} />}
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

export { Quote }
