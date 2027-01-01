import { beforeEach, describe, expect, mock, test } from "bun:test"

import { createTheme, MantineProvider, Modal } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { fireEvent, render, screen } from "@testing-library/react"

import { Coin } from "../../../src/components/Coin.tsx"
import { EMPTY } from "../../../src/constants/shared.ts"
import { Pattern } from "../../../src/constants/ui.ts"
import { type CoinProps } from "../../../src/types/shared.ts"

const vibrateMock = mock((): boolean => true)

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

const renderCoin = (overrides: Partial<CoinProps> = {}): void => {
  const props = {
    close: mock((): void => undefined),
    isOpened: false,
    months: 0,
    open: mock((): void => undefined),
    years: 0,
    ...overrides
  } satisfies CoinProps

  render(
    <MantineProvider theme={theme}>
      <Coin {...props} />
    </MantineProvider>
  )
}

const RE_SHOW_COIN = /show milestone coin/iv

const ZERO_MONTHS = 0
const ONE_MONTH = 1
const SIX_MONTHS = 6
const ONE_YEAR = 1
const LONGEST_YEARS = 3888
const MIN_INVALID_YEARS = 4000
const MAX_INVALID_YEARS = 9999

interface CoinCase {
  expectedLabel: string
  expectedNumeral: string
  label: string
  months: number
  years: number
}

beforeEach((): void => {
  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vibrateMock,
    writable: true
  })
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Coin", (): void => {
  test("displays button and calls openCoin when clicked", (): void => {
    const openCoin = mock((): void => undefined)

    renderCoin({ open: openCoin })

    expect(screen.queryByText("Milestone Coin")).not.toBeInTheDocument()

    const button = screen.getByRole("button", { name: RE_SHOW_COIN })

    fireEvent.click(button)

    expect(openCoin).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Medium)
  })

  test.each<CoinCase>([
    { expectedLabel: "0 Months", expectedNumeral: EMPTY, label: "zero months", months: ZERO_MONTHS, years: 0 },
    { expectedLabel: "1 Month", expectedNumeral: "I", label: "one month", months: ONE_MONTH, years: 0 },
    { expectedLabel: "6 Months", expectedNumeral: "VI", label: "six months", months: SIX_MONTHS, years: 0 },
    { expectedLabel: "1 Year", expectedNumeral: "I", label: "one year", months: 0, years: ONE_YEAR },
    {
      expectedLabel: "3,888 Years",
      expectedNumeral: "MMMDCCCLXXXVIII",
      label: "longest",
      months: 0,
      years: LONGEST_YEARS
    }
  ])("displays coin for $label", ({ expectedLabel, expectedNumeral, months, years }: CoinCase): void => {
    renderCoin({ isOpened: true, months, years })

    const recovery = screen.getByText("RECOVERY")

    expect(screen.getByText("Milestone Coin")).toBeInTheDocument()
    expect(screen.getByText(expectedLabel)).toBeInTheDocument()
    expect(recovery).toBeInTheDocument()
    expect(recovery.previousElementSibling).toHaveTextContent(expectedNumeral)
  })

  test("displays empty numeral when years exceed maximum", (): void => {
    const invalidYears = fake.number.int({ max: MAX_INVALID_YEARS, min: MIN_INVALID_YEARS })

    renderCoin({ isOpened: true, months: 0, years: invalidYears })

    const recovery = screen.getByText("RECOVERY")

    expect(screen.getByText(`${invalidYears.toLocaleString()} Years`)).toBeInTheDocument()
    expect(recovery).toBeInTheDocument()
    expect(recovery.previousElementSibling).toHaveTextContent("")
  })

  test("calls closeCoin", (): void => {
    const closeCoin = mock((): void => undefined)

    renderCoin({ close: closeCoin, isOpened: true })

    fireEvent.click(screen.getByTestId("close"))

    expect(closeCoin).toHaveBeenCalledTimes(1)
  })

  test("reflips coin and vibrates when clicked", (): void => {
    vibrateMock.mockClear()

    renderCoin({ isOpened: true, months: ONE_MONTH, years: 0 })

    const coin = screen.getByRole("button", { name: "Flip Coin" })

    expect(coin).toHaveClass("coin-flip")
    expect(coin).not.toHaveClass("coin-reflip")

    fireEvent.click(coin)

    const reflippedCoin = screen.getByRole("button", { name: "Flip Coin" })

    expect(reflippedCoin).toHaveClass("coin-flip", "coin-reflip")
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Short)
  })
})
