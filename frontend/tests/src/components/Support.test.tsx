// cSpell: ignore samhsa

import { describe, expect, mock, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { render, screen } from "@testing-library/react"
import { userEvent } from "@testing-library/user-event"

import { Support } from "../../../src/components/Support.tsx"
import { type ISupportProps } from "../../../src/utils/interfaces/ISupportProps.ts"

const renderSupport = (overrides: Partial<ISupportProps> = {}): { closeSupport: ReturnType<typeof mock> } => {
  const closeSupport = mock((): void => undefined)

  render(<Support closeSupport={closeSupport} openedSupport={true} {...overrides} />, {
    wrapper: MantineProvider
  })

  return { closeSupport }
}

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Support", (): void => {
  test("does not render content when closed", (): void => {
    renderSupport({ openedSupport: false })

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

    expect(call988Links).toHaveLength(2)

    for (const link of call988Links) {
      expect(link).toHaveAttribute("href", "tel:988")
    }

    expect(screen.getByRole("link", { name: "Text 838255" })).toHaveAttribute("href", "sms:838255")
    expect(screen.getByRole("link", { name: "Call 1-800-662-4357" })).toHaveAttribute("href", "tel:1-800-662-4357")
    expect(screen.getByRole("link", { name: "Text HOME to 741741" })).toHaveAttribute("href", "sms:741741?&body=HOME")
    expect(screen.getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911")
  })

  test("calls closeSupport when close button is clicked", async (): Promise<void> => {
    const { closeSupport } = renderSupport()

    const user = userEvent.setup()

    await user.click(screen.getByTestId("close"))

    expect(closeSupport).toHaveBeenCalledTimes(1)
  })
})
