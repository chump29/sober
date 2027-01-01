/// <reference types="vite/client" />

import { type CSSProperties, type JSX } from "react"

import { IconCheck } from "@tabler/icons-react"

import { Anchor, Button, Group, Modal, Stack, Tooltip } from "@mantine/core"

import { default as Markdown } from "markdown-to-jsx"

import { default as changelogFile } from "../../../CHANGELOG.md?raw"

const h1Style: CSSProperties = {
  borderBottom: "1px solid transparent",
  borderImage: "var(--border-fade)",
  color: "var(--accent-orange)",
  marginBottom: "1em",
  marginTop: 0,
  paddingBottom: "0.3em",
  textAlign: "center"
}

const h2Style: CSSProperties = {
  color: "var(--accent-lime)",
  fontStyle: "italic",
  marginBottom: "0.5em"
}

const h3Style: CSSProperties = {
  marginBottom: "0.25em",
  marginTop: "0.75em"
}

interface ChangelogProps {
  isOpened: boolean
  onClose: () => void
}

const Changelog = ({ isOpened, onClose }: ChangelogProps): JSX.Element => (
  <Modal onClose={onClose} opened={isOpened}>
    <Stack gap="xs">
      <Markdown
        options={{
          overrides: {
            a: {
              component: Anchor,
              props: {
                c: "var(--accent-cyan)",
                rel: "noreferrer",
                target: "_blank",
                underline: "never"
              }
            },
            h1: {
              props: {
                style: h1Style
              }
            },
            h2: {
              props: {
                style: h2Style
              }
            },
            h3: {
              props: {
                style: h3Style
              }
            },
            ul: {
              props: {
                style: {
                  marginTop: "0.25em"
                }
              }
            }
          }
        }}>
        {changelogFile}
      </Markdown>
      <Group justify="flex-end">
        <Tooltip label="Got it">
          <Button
            bg="var(--gradient-primary)"
            c="var(--text-dark)"
            // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
            className="btn-tactile"
            data-autofocus={true}
            leftSection={<IconCheck size={20} />}
            onClick={onClose}>
            Got It
          </Button>
        </Tooltip>
      </Group>
    </Stack>
  </Modal>
)

export { Changelog }
