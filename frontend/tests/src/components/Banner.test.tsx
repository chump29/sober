import { beforeEach, describe, expect, test } from "bun:test"

import { MantineProvider } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { render, screen } from "@testing-library/react"

import { Banner } from "../../../src/components/Banner.tsx"
import { Page } from "../../../src/utils/index.ts"

const pages: readonly [Page, string, string][] = [
  [Page.Home, "Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  [Page.Milestones, "Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  [Page.Settings, "Progress, Your Way", "Make this space your own."],
  [Page.Stats, "Progress, by the Numbers", "See how far you've come and what you've accomplished."]
]

const getOklch = (): string => {
  const l = fake.number.float({ fractionDigits: 2, max: 100, min: 0 })
  const c = fake.number.float({ fractionDigits: 4, max: 0.4, min: 0 })
  const h = fake.number.float({ fractionDigits: 2, max: 360, min: 0 })

  return `oklch(${l}% ${c} ${h}deg)`
}

const reBanner = /url\("data:image\/svg\+xml;base64,[a-z\d+/=]+"\)/iu

beforeEach((): void => {
  document.documentElement.style.setProperty("--accent-blue", getOklch())
  document.documentElement.style.setProperty("--accent-cyan", getOklch())
  document.documentElement.style.setProperty("--accent-green", getOklch())
  document.documentElement.style.setProperty("--accent-orange", getOklch())
  document.documentElement.style.setProperty("--accent-purple", getOklch())
  document.documentElement.style.setProperty("--accent-red", getOklch())
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Banner", (): void => {
  test.each(pages)("renders for %s", (page: Page, title: string, subtitle: string): void => {
    // ! FOR TESTING
    //render(<Banner page={page} />, { wrapper: MantineProvider })
    render(<Banner page={page} useNew={false} />, { wrapper: MantineProvider })

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument()
    expect(screen.getByText(subtitle)).toBeInTheDocument()

    const banner = screen.getByTestId("banner")

    expect(banner.style.getPropertyValue("--banner-pattern")).toMatch(reBanner)
  })
})
