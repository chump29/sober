import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Prettify } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { type RenderResult, render, screen, waitFor } from "@testing-library/react"
import { colord, extend } from "colord"
import { default as mixPlugin } from "colord/plugins/mix"

import { type UserAvatarProps } from "../../../src/types/shared.ts"
import { getObjectValues } from "../../../src/utils/index.ts"
import { AvatarType } from "../../../src/utils/schemas.ts"

extend([mixPlugin])

const mockToDataUri = mock((): string => fake.image.dataUri({ height: 36, type: "svg-uri", width: 36 }))
const mockToString = mock((): string => '<svg><rect fill="#ffd89b" width="36" height="36"/></svg>')

type MockComponent = Record<string, unknown>

const MockDiceBear = mock(
  (): MockComponent => ({
    toDataUri: mockToDataUri,
    toString: mockToString
  })
)

const MockStyle = mock((): MockComponent => ({ isMockStyle: true }))

mock.module("@dicebear/styles/glass.json", (): MockComponent => ({ default: { mockStyle: "glass" } }))
mock.module("@dicebear/styles/landscape.json", (): MockComponent => ({ default: { mockStyle: "landscape" } }))
mock.module("@dicebear/styles/waves.json", (): MockComponent => ({ default: { mockStyle: "waves" } }))

mock.module(
  "@dicebear/core/lite",
  (): MockComponent => ({
    Avatar: MockDiceBear,
    Style: MockStyle
  })
)

const { UserAvatar }: { UserAvatar: (props: UserAvatarProps) => JSX.Element } = await import(
  "../../../src/components/UserAvatar.tsx"
) // set up mocks first

type UserAvatarTestProps = Prettify<
  UserAvatarProps & {
    "data-testid"?: string
  }
>

const renderAvatar = (props: UserAvatarTestProps): RenderResult =>
  render(<UserAvatar type={AvatarType.Glass} {...props} />, { wrapper: MantineProvider })

beforeEach((): void => {
  MockDiceBear.mockClear()
  mockToDataUri.mockClear()
  mockToString.mockClear()
  mockToString.mockReturnValue('<svg><rect fill="#ffd89b" width="36" height="36"/></svg>')
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("UserAvatar", () => {
  test("renders fallback without loading dicebear when type is omitted", (): void => {
    const name = fake.person.firstName()

    render(<UserAvatar name={name} />, { wrapper: MantineProvider })

    expect(MockDiceBear).not.toHaveBeenCalled()
    expect(screen.getByText(name.charAt(0).toUpperCase())).toBeInTheDocument()
  })

  test("renders the avatar image with correct alt text and generated data uri", async (): Promise<void> => {
    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      const avatarImg = screen.getByRole("img", { name })

      expect(avatarImg).toBeInTheDocument()
      expect(avatarImg.getAttribute("src")).toStartWith("data:image/svg+xml;")
    })
  })

  test("initializes dicebear with the correct options based on the name prop", async (): Promise<void> => {
    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(1)
    })

    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), {
      animation: true,
      backgroundColor: expect.any(Array),
      seed: name,
      size: 36
    })
  })

  test("uses custom seed prop instead of name when provided", async (): Promise<void> => {
    const name = fake.person.firstName()

    const seed = crypto.randomUUID().replaceAll("-", "")

    renderAvatar({ name, seed })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(1)
    })

    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), {
      animation: true,
      backgroundColor: expect.any(Array),
      seed,
      size: 36
    })
    expect(screen.getByText(name.charAt(0).toUpperCase())).toBeInTheDocument()
  })

  test("switches avatar style and deduplicates concurrent style loads", async (): Promise<void> => {
    const name = fake.person.firstName()

    const { rerender } = render(
      <MantineProvider>
        <UserAvatar name={name} type={AvatarType.Waves} />
        <UserAvatar name={name} type={AvatarType.Waves} />
      </MantineProvider>
    )

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(2)
    })

    rerender(
      <MantineProvider>
        <UserAvatar name={name} type={AvatarType.Landscape} />
      </MantineProvider>
    )

    const TIMES = 3

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(TIMES)
    })
  })

  test("displays the uppercase first initial of the name with aria-hidden", (): void => {
    const name = fake.person.firstName().toLowerCase()

    const expectedInitial = name.charAt(0).toUpperCase()

    renderAvatar({ name })

    const initial = screen.getByText(expectedInitial)

    expect(initial).toBeInTheDocument()
    expect(initial).toHaveAttribute("aria-hidden", "true")
  })

  test("forwards additional props to the underlying mantine avatar", (): void => {
    const name = fake.person.firstName()

    const customClass = fake.lorem.slug()

    const testId = fake.string.alphanumeric(10)

    renderAvatar({ className: customClass, "data-testid": testId, name, radius: "xl" })

    const avatarWrapper = screen.getByTestId(testId)

    expect(avatarWrapper).toBeInTheDocument()
    expect(avatarWrapper).toHaveClass(customClass)
  })

  test("memoizes the dicebear uri and only recalculates when the name or seed changes", async (): Promise<void> => {
    const firstName = fake.person.firstName()

    const secondName = `${firstName}_updated`

    const customSeed = crypto.randomUUID().replaceAll("-", "")

    const { rerender } = renderAvatar({ name: firstName })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(1)
    })

    rerender(<UserAvatar name={firstName} type={AvatarType.Glass} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(1)

    rerender(<UserAvatar name={secondName} type={AvatarType.Glass} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(2)

    rerender(<UserAvatar name={secondName} seed={customSeed} type={AvatarType.Glass} />)

    const TIMES = 3

    expect(MockDiceBear).toHaveBeenCalledTimes(TIMES)
  })

  test("handles an empty string name gracefully without crashing", async (): Promise<void> => {
    renderAvatar({ name: "" })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ seed: "" }))
    })

    expect(screen.getByText("?")).toBeInTheDocument()
  })

  test("selects contrasting light text color on dark svg backgrounds", async (): Promise<void> => {
    const darkBg = "#0b1d3a"

    const MIX = 0.92

    const expected = colord(darkBg).mix("#f3f7ff", MIX).toHex()

    mockToString.mockReturnValue(`<svg><stop stop-color="${darkBg}"/></svg>`)

    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      const initial = screen.getByText(name.charAt(0).toUpperCase())

      expect(initial.style.color).toBe(expected)
    })
  })

  test("falls back to default text color when svg has no valid color attributes", async (): Promise<void> => {
    mockToString.mockReturnValue("<svg><rect width='36' height='36'/></svg>")

    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      const initial = screen.getByText(name.charAt(0).toUpperCase())

      expect(initial.style.color).toBe("var(--text-primary)")
    })
  })

  test.each(getObjectValues(AvatarType))("loads style %s", async (type: AvatarType): Promise<void> => {
    const name = fake.person.firstName()

    render(<UserAvatar name={name} type={type} />, { wrapper: MantineProvider })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ seed: name }))
    })
  })

  test("falls back to default text color when svg color is invalid", async (): Promise<void> => {
    mockToString.mockReturnValue('<svg><rect fill="#12345" width="36" height="36"/></svg>')

    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      const initial = screen.getByText(name.charAt(0).toUpperCase())

      expect(initial.style.color).toBe("var(--text-primary)")
    })
  })
})
