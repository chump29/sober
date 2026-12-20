import { type CSSProperties, type JSX, useState } from "react"

import { IconQuote, IconX } from "@tabler/icons-react"

import { ActionIcon, Button, Center, Collapse, Group, Paper, Stack, Text, Tooltip } from "@mantine/core"
import { useDisclosure } from "@mantine/hooks"

import { type Nullable } from "@postfmly/types"

import { array, nonEmpty, pipe } from "valibot"

import { getRandomElement } from "../utils/helpers.ts"
import { QuoteSchema, type Quote as QuoteType, validate } from "../utils/schemas.ts"
import { default as quotesFile } from "./quotes.json" with { type: "json" }

const FALLBACK: QuoteType = ["One day at a time.", "Unknown"] as const

const quotes: Readonly<QuoteType[]> = validate(quotesFile, pipe(array(QuoteSchema), nonEmpty())) ?? [FALLBACK]

const selectedQuote: QuoteType = getRandomElement(quotes) ?? FALLBACK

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

  if (dismissed) {
    return null
  }

  const label = expanded ? "Hide" : "Show"

  const [quote, author] = selectedQuote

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
                “{quote}”
              </Text>
              <Group gap="xs" justify="flex-end">
                <Text c="var(--text-secondary)" size="xs">
                  &ndash; {author}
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
