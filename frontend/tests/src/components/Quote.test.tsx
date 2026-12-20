import { describe, expect, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { fireEvent, render, screen } from "@testing-library/react"

import { Quote } from "../../../src/components/Quote.tsx"

const RE_QUOTE = /“.*”/v
const RE_AUTHOR = /– .+/v

const renderQuote = (): void => {
  render(<Quote />, { wrapper: MantineProvider })
}

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Quote", (): void => {
  test("renders collapsed by default and toggles expansion", (): void => {
    renderQuote()

    const toggleButton = screen.getByRole("button", { name: "Show Quote" })

    expect(toggleButton).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Dismiss Quote" })).toBeInTheDocument()
    expect(screen.getByText(RE_QUOTE)).toBeInTheDocument()
    expect(screen.getByText(RE_AUTHOR)).toBeInTheDocument()

    fireEvent.click(toggleButton)

    expect(screen.getByRole("button", { name: "Hide Quote" })).toBeInTheDocument()

    fireEvent.click(screen.getByRole("button", { name: "Hide Quote" }))

    expect(screen.getByRole("button", { name: "Show Quote" })).toBeInTheDocument()
  })

  test("hides quote when dismissed", (): void => {
    renderQuote()

    const dismissButton = screen.getByRole("button", { name: "Dismiss Quote" })

    expect(dismissButton).toBeVisible()

    fireEvent.click(dismissButton)

    expect(screen.queryByRole("button", { name: "Dismiss Quote" })).not.toBeInTheDocument()
  })
})
