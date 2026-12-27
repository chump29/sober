import { beforeEach, describe, expect, mock, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { fireEvent, render, screen } from "@testing-library/react"

import { Support } from "../../../src/components/Support.tsx"
import { Pattern } from "../../../src/constants/ui.ts"
import { type ModalProps } from "../../../src/types/ui.ts"

const vibrateMock = mock((): boolean => true)

const renderSupport = (overrides: Partial<ModalProps> = {}): { closeSupport: ReturnType<typeof mock> } => {
  const closeSupport = mock((): void => undefined)

  render(<Support close={closeSupport} isOpened={true} {...overrides} />, {
    wrapper: MantineProvider
  })

  return { closeSupport }
}

beforeEach((): void => {
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vibrateMock,
    writable: true
  })
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Support", (): void => {
  test("does not render content when closed", (): void => {
    renderSupport({ isOpened: false })

    expect(screen.queryByText("Crisis & Support")).toBeNull()
  })

  test("renders header and all helpline cards", (): void => {
    renderSupport()

    expect(screen.getByText("Crisis & Support")).toBeInTheDocument()
    expect(
      screen.getByText("You don't have to go through this alone. Free, confidential help is available 24/7.")
    ).toBeInTheDocument()
    expect(screen.getByText("988 Suicide & Crisis Lifeline")).toBeInTheDocument()
    expect(screen.getByText("Veterans Crisis Line")).toBeInTheDocument()
    expect(screen.getByText("SAMHSA National Helpline")).toBeInTheDocument()
    expect(screen.getByText("Crisis Text Line")).toBeInTheDocument()
  })

  test("renders clickable tel: and sms: links with expected links", (): void => {
    renderSupport()

    const call988Links = screen.getAllByRole("link", { name: "Call 988" })
    const textVeteransLink = screen.getByRole("link", { name: "Text 838255" })
    const callSamhsaLink = screen.getByRole("link", { name: "Call 1-800-662-4357" })
    const textCrisisLink = screen.getByRole("link", { name: "Text HOME to 741741" })
    const call911Link = screen.getByRole("link", { name: "911" })

    expect(call988Links).toHaveLength(2)

    for (const link of call988Links) {
      expect(link).toHaveAttribute("href", "tel:988")
    }

    expect(textVeteransLink).toHaveAttribute("href", "sms:838255")
    expect(callSamhsaLink).toHaveAttribute("href", "tel:1-800-662-4357")
    expect(textCrisisLink).toHaveAttribute("href", "sms:741741?&body=HOME")
    expect(call911Link).toHaveAttribute("href", "tel:911")

    const allLinks = [...call988Links, textVeteransLink, callSamhsaLink, textCrisisLink, call911Link]

    for (const link of allLinks) {
      fireEvent.click(link)
    }

    expect(navigator.vibrate).toHaveBeenCalledTimes(allLinks.length)
    expect(navigator.vibrate).toHaveBeenLastCalledWith(Pattern.Medium)
  })

  test("calls closeSupport when close button is clicked", (): void => {
    const { closeSupport } = renderSupport()

    fireEvent.click(screen.getByTestId("close"))

    expect(closeSupport).toHaveBeenCalledTimes(1)
  })
})
