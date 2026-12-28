import { describe, expect, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { fireEvent, render, screen } from "@testing-library/react"

import { Equivalent } from "../../../src/components/Equivalent.tsx"

const RE_EQUIVALENT_TEXT = /^You could .+ .+\.$/v
const RE_FRACTION_TEXT = /^You could .+ 0\.\d+ of a .+\.$/v
const RE_COMMENT_TEXT = /^Based on .+/v

const renderEquivalent = (substanceId: number, total: number): void => {
  render(<Equivalent substanceId={substanceId} total={total} />, { wrapper: MantineProvider })
}

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Equivalent", (): void => {
  test("renders equivalent cost and rerolls to a new item", (): void => {
    const substanceId = fake.number.int({ max: 100, min: 1 })

    const total = fake.number.float({ fractionDigits: 2, max: 5000, min: 10 })

    renderEquivalent(substanceId, total)

    expect(screen.getByText("EQUIVALENT COST")).toBeInTheDocument()
    expect(screen.getByText("What your savings could purchase")).toBeInTheDocument()

    const rerollButton = screen.getByRole("button", { name: "Show another equivalency" })

    expect(rerollButton).toBeInTheDocument()

    const initialText = screen.getByText(RE_EQUIVALENT_TEXT).textContent

    fireEvent.click(rerollButton)

    const nextText = screen.getByText(RE_EQUIVALENT_TEXT).textContent

    expect(nextText).not.toBe(initialText)
  })

  test("renders fractional item when total is less than minimum non-fractional cost", (): void => {
    const substanceId = fake.number.int({ max: 200, min: 101 })

    const total = fake.number.float({ fractionDigits: 4, max: 0.0099, min: 0.0001 })

    renderEquivalent(substanceId, total)

    expect(screen.getByText(RE_FRACTION_TEXT)).toBeInTheDocument()
    expect(screen.getByText(RE_COMMENT_TEXT)).toBeInTheDocument()
  })

  test("persists cached equivalent per substance across remounts", (): void => {
    const substanceId = fake.number.int({ max: 300, min: 201 })

    const total = fake.number.float({ fractionDigits: 2, max: 5000, min: 10 })

    const { unmount } = render(<Equivalent substanceId={substanceId} total={total} />, { wrapper: MantineProvider })

    const firstRenderText = screen.getByText(RE_EQUIVALENT_TEXT).textContent

    unmount()

    renderEquivalent(substanceId, total)

    expect(screen.getByText(RE_EQUIVALENT_TEXT).textContent).toBe(firstRenderText)
  })
})
