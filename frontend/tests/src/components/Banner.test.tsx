// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { render, screen } from "@testing-library/react"

import { Banner } from "../../../src/components/Banner.tsx"
import { BANNER_QUOTES, Page } from "../../../src/constants/ui.ts"
import { getObjectValues } from "../../../src/utils/helpers.ts"

type MockComponent = Record<string, unknown>

const COLOR_COUNT = 4

let lastGradientColors: Readonly<string[]> = []

const mockMeshGradient = ({ options }: { options: { colors: Readonly<string[]> } }): JSX.Element => {
  lastGradientColors = options.colors

  return <canvas data-testid="mesh-gradient" />
}

mock.module(
  "@mesh-gradient/react",
  (): MockComponent => ({
    MeshGradient: mockMeshGradient
  })
)

const pages = getObjectValues(Page).map((page: Page): Readonly<[Page, string, string]> => {
  const [title, subtitle] = BANNER_QUOTES[page]

  return [page, title, subtitle]
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Banner", (): void => {
  test.each(pages)("renders for %s", (page: Page, title: string, subtitle: string): void => {
    render(<Banner page={page} />, { wrapper: MantineProvider })

    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument()
    expect(screen.getByText(subtitle)).toBeInTheDocument()
    expect(screen.getByTestId("banner")).toBeInTheDocument()
    expect(screen.getByTestId("mesh-gradient")).toBeInTheDocument()
    expect(lastGradientColors).toHaveLength(COLOR_COUNT)
  })
})
