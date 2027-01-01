import { describe, expect, mock, test } from "bun:test"

import { createTheme, MantineProvider, Modal } from "@mantine/core"

import { render, screen } from "@testing-library/react"
import { userEvent } from "@testing-library/user-event"

import { Changelog } from "../../../src/components/Changelog.tsx"

const theme = createTheme({
  components: {
    Modal: Modal.extend({
      defaultProps: {
        transitionProps: {
          duration: 0
        }
      }
    })
  }
})

const renderModal = (isOpened: boolean, onClose: () => void = mock()): ReturnType<typeof render> =>
  render(
    <MantineProvider theme={theme}>
      <Changelog isOpened={isOpened} onClose={onClose} />
    </MantineProvider>
  )

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Changelog", (): void => {
  test("does not render content when closed", (): void => {
    renderModal(false)

    expect(screen.queryByRole("heading", { level: 1 })).toBeNull()

    expect(screen.queryByRole("button", { name: "Got It" })).toBeNull()
  })

  test("renders changelog markdown headings, list items, and links when opened", (): void => {
    renderModal(true)

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 2 }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0)

    const links = screen.queryAllByRole("link")

    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank")
      expect(link).toHaveAttribute("rel", "noreferrer")
    }
  })

  test("calls onClose when Got It button or Escape key is pressed", async (): Promise<void> => {
    const user = userEvent.setup()

    const onClose = mock((): void => undefined)

    renderModal(true, onClose)

    await user.click(screen.getByRole("button", { name: "Got It" }))

    expect(onClose).toHaveBeenCalledTimes(1)

    await user.keyboard("{Escape}")

    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
