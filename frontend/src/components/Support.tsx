// cSpell: ignore samhsa

import { type JSX } from "react"

import { IconLifebuoy, IconMessage, IconPhone, IconX } from "@tabler/icons-react"

import { Box, Button, Group, Modal, Paper, Stack, Text, Title, Tooltip } from "@mantine/core"

import { type ISupport } from "../utils/interfaces/ISupport.ts"
import { type ISupportProps } from "../utils/interfaces/ISupportProps.ts"

const numbers: readonly ISupport[] = [
  {
    description: "Free, confidential 24/7 support for anyone in suicidal crisis or emotional distress.",
    name: "988 Suicide & Crisis Lifeline",
    number: "988"
  },
  {
    description:
      "Free, confidential 24/7 support for Veterans, service members, and their families—no VA enrollment required.",
    ext: "Press 1",
    name: "Veterans Crisis Line",
    number: "988",
    sms: "838255",
    smsNumber: "838255"
  },
  {
    description:
      "Free, confidential 24/7 treatment referral and information service for substance use and mental health.",
    name: "SAMHSA National Helpline",
    number: "1-800-662-4357"
  },
  {
    description: "Free, 24/7 text support with a trained crisis counselor.",
    name: "Crisis Text Line",
    sms: "741741?&body=HOME",
    smsNumber: "741741",
    smsText: "HOME"
  }
]

export const Support = ({ closeSupport, openedSupport }: ISupportProps): JSX.Element => (
  <Modal onClose={closeSupport} opened={openedSupport}>
    <Stack gap="sm">
      <Group justify="flex-end" w="100%">
        <Tooltip label="Close">
          <Button aria-label="Close" data-testid="close" onClick={closeSupport} p="xs" variant="transparent">
            <IconX size={20} />
          </Button>
        </Tooltip>
      </Group>
      <Group gap="sm" wrap="nowrap">
        <Box
          bdrs={999}
          bg="var(--bg-active)"
          c="var(--accent-green)"
          display="flex"
          h={44}
          style={{
            alignItems: "center",
            flexShrink: 0,
            justifyContent: "center"
          }}
          w={44}>
          <IconLifebuoy size={24} />
        </Box>
        <Stack gap="xs">
          <Title order={4}>Crisis &amp; Support</Title>
          <Text c="var(--text-muted)" size="xs">
            You don't have to go through this alone. Free, confidential help is available 24/7.
          </Text>
        </Stack>
      </Group>
      <Stack gap="sm" py="md">
        {numbers.map((support: ISupport): JSX.Element => {
          const hasPhone = support.number !== undefined

          const hasSMS = support.sms !== undefined

          const smsTarget = support.smsNumber ?? support.number

          return (
            <Paper bg="var(--bg-secondary)" key={support.name} p="sm" withBorder={true}>
              <Stack gap="xs">
                <Group justify="space-between" wrap="wrap">
                  <Text c="var(--text-primary)" fw="bold" size="sm">
                    {support.name}
                  </Text>
                  <Text c="var(--accent-orange)" ff="monospace" fw="bold" size="sm" style={{ whiteSpace: "nowrap" }}>
                    {(hasPhone ? support.number : smsTarget) ?? null}
                    {support.ext === undefined ? null : <Text component="sup" size="xs">{` (${support.ext})`}</Text>}
                    {hasPhone && hasSMS && smsTarget !== undefined ? ` / ${smsTarget}` : null}
                  </Text>
                </Group>
                <Text c="var(--text-muted)" size="xs">
                  {support.description}
                </Text>
                <Group grow={true}>
                  {hasPhone ? (
                    <Tooltip label={`Call ${support.number}`}>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        component="a"
                        href={`tel:${support.number}`}
                        leftSection={
                          <Box
                            bdrs={999}
                            bg="var(--bg-aa)"
                            c="var(--text-secondary)"
                            display="flex"
                            h={24}
                            style={{
                              alignItems: "center",
                              flexShrink: 0,
                              justifyContent: "center"
                            }}
                            visibleFrom="sm"
                            w={24}>
                            <IconPhone size={16} />
                          </Box>
                        }
                        size="xs">
                        {`Call ${support.number}`}
                      </Button>
                    </Tooltip>
                  ) : null}
                  {hasSMS ? (
                    <Tooltip
                      label={
                        support.smsText === undefined ? `Text ${smsTarget}` : `Text ${support.smsText} to ${smsTarget}`
                      }>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        component="a"
                        href={`sms:${support.sms}`}
                        leftSection={
                          <Box
                            bdrs={999}
                            bg="var(--bg-aa)"
                            c="var(--text-secondary)"
                            display="flex"
                            h={24}
                            style={{
                              alignItems: "center",
                              flexShrink: 0,
                              justifyContent: "center"
                            }}
                            visibleFrom="sm"
                            w={24}>
                            <IconMessage size={16} />
                          </Box>
                        }
                        size="xs">
                        {support.smsText === undefined
                          ? `Text ${smsTarget}`
                          : `Text ${support.smsText} to ${smsTarget}`}
                      </Button>
                    </Tooltip>
                  ) : null}
                </Group>
              </Stack>
            </Paper>
          )
        })}
      </Stack>
      <Text c="var(--text-muted)" size="xs" ta="center">
        If you are in immediate physical danger, please call{" "}
        <Text c="var(--accent-red)" component="a" fw="bold" href="tel:911">
          911
        </Text>{" "}
        or go to your nearest emergency room.
      </Text>
    </Stack>
  </Modal>
)
