import { describe, expect, jest, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { act, fireEvent, render, screen } from "@testing-library/react"

import { Equivalent } from "../../../src/components/Equivalent.tsx"
import { default as equivalentsFile } from "../../../src/components/equivalents.json" with { type: "json" }
import { EMPTY } from "../../../src/constants/shared.ts"

const RE_EQUIVALENT_TEXT = /^You could .+ .+\.$/v
const RE_FRACTION_TEXT = /^You could .+ 0\.\d+ of a .+\.$/v
const RE_COMMENT_TEXT = /^Based on .+/v

const REROLL_COOLDOWN_MS = 500

const fractionalItems = equivalentsFile.filter((item): boolean => Boolean(item.includeFraction))
const minCost = Math.min(...equivalentsFile.map((item): number => item.cost))

const renderEquivalent = (substanceId: number, total: number): void => {
  render(<Equivalent substanceId={substanceId} total={total} />, { wrapper: MantineProvider })
}

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Equivalent", (): void => {
  test("renders equivalent cost, disables button during cooldown, and rerolls to a new item", (): void => {
    jest.useFakeTimers()

    try {
      const substanceId = fake.number.int({ max: 100, min: 1 })

      const total = fake.number.float({ fractionDigits: 2, max: 5000, min: 10 })

      renderEquivalent(substanceId, total)

      expect(screen.getByText("EQUIVALENT COST")).toBeInTheDocument()
      expect(screen.getByText("What your savings could purchase")).toBeInTheDocument()

      const rerollButton = screen.getByRole("button", { name: "Show another equivalency" })

      expect(rerollButton).toBeEnabled()

      const initialText = screen.getByText(RE_EQUIVALENT_TEXT).textContent

      fireEvent.click(rerollButton)

      const nextText = screen.getByText(RE_EQUIVALENT_TEXT).textContent

      expect(nextText).not.toBe(initialText)
      expect(rerollButton).toBeDisabled()

      fireEvent.click(rerollButton)

      expect(screen.getByText(RE_EQUIVALENT_TEXT).textContent).toBe(nextText)

      act((): void => {
        jest.advanceTimersByTime(REROLL_COOLDOWN_MS)
      })

      expect(rerollButton).toBeEnabled()
    } finally {
      jest.useRealTimers()
    }
  })

  test("cycles through all eligible items without repeating before resetting deck", (): void => {
    jest.useFakeTimers()

    try {
      const substanceId = fake.number.int({ max: 200, min: 101 })

      const NINETY_PERCENT = 0.9
      const ONE_PERCENT = 0.01
      const total = fake.number.float({ fractionDigits: 4, max: minCost * NINETY_PERCENT, min: minCost * ONE_PERCENT })

      renderEquivalent(substanceId, total)

      expect(screen.getByText(RE_FRACTION_TEXT)).toBeInTheDocument()
      expect(screen.getByText(RE_COMMENT_TEXT)).toBeInTheDocument()

      const rerollButton = screen.getByRole("button", { name: "Show another equivalency" })

      const seenTexts = new Set<string>([screen.getByText(RE_EQUIVALENT_TEXT).textContent ?? EMPTY])

      for (let i = 0; i < fractionalItems.length - 1; i += 1) {
        fireEvent.click(rerollButton)

        seenTexts.add(screen.getByText(RE_EQUIVALENT_TEXT).textContent ?? EMPTY)

        act((): void => {
          jest.advanceTimersByTime(REROLL_COOLDOWN_MS)
        })
      }

      expect(seenTexts.size).toBe(fractionalItems.length)

      const lastBeforeReset = screen.getByText(RE_EQUIVALENT_TEXT).textContent

      fireEvent.click(rerollButton)

      expect(screen.getByText(RE_EQUIVALENT_TEXT).textContent).not.toBe(lastBeforeReset)

      act((): void => {
        jest.advanceTimersByTime(REROLL_COOLDOWN_MS)
      })
    } finally {
      jest.useRealTimers()
    }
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
