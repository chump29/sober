import { describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { render, screen } from "@testing-library/react"

import { Banner } from "../../../src/components/Banner.tsx"
import { Page } from "../../../src/utils/index.ts"

type MockComponent = Record<string, unknown>

const mockMeshGradient = (): JSX.Element => <canvas data-testid="mesh-gradient" />
mock.module(
  "@mesh-gradient/react",
  (): MockComponent => ({
    MeshGradient: mockMeshGradient
  })
)

const pages: readonly [Page, string, string][] = [
  [Page.Home, "Progress, Not Perfection", "One second, one minute, one hour, one day at a time."],
  [Page.Milestones, "Progress, a Celebration", "Every milestone is a reminder of how far you've come."],
  [Page.Settings, "Progress, Your Way", "Make this space your own."],
  [Page.Stats, "Progress, by the Numbers", "See how far you've come and what you've accomplished."]
]

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Banner", (): void => {
  test.each(pages)("renders for %s", (page: Page, title: string, subtitle: string): void => {
    render(<Banner page={page} />, { wrapper: MantineProvider })

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument()
    expect(screen.getByText(subtitle)).toBeInTheDocument()
    expect(screen.getByTestId("banner")).toBeInTheDocument()
    expect(screen.getByTestId("mesh-gradient")).toBeInTheDocument()
  })
})
