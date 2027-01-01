// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { type Prettify } from "@postfmly/types"

import { fakerEN_US as fake } from "@faker-js/faker"
import { type RenderResult, render, screen, waitFor } from "@testing-library/react"
import { colord, extend } from "colord"
import { default as mixPlugin } from "colord/plugins/mix"

import { EMPTY } from "../../../src/constants/shared.ts"
import { AvatarType } from "../../../src/constants/ui.ts"
import { type UserAvatarProps } from "../../../src/types/shared.ts"
import { getObjectValues, getRandomSeed } from "../../../src/utils/helpers.ts"

extend([mixPlugin])

const AVATAR_SIZE = 36
const THREE_CALLS = 3
const MIX = 0.92
const DEFAULT_SVG = `<svg><rect fill="#ffd89b" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}"/></svg>`

const mockToDataUri = mock((): string =>
  fake.image.dataUri({ height: AVATAR_SIZE, type: "svg-uri", width: AVATAR_SIZE })
)
const mockToString = mock((): string => DEFAULT_SVG)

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
  mockToString.mockReturnValue(DEFAULT_SVG)
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("UserAvatar", (): void => {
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
      size: AVATAR_SIZE
    })
  })

  test("uses custom seed prop instead of name when provided", async (): Promise<void> => {
    const name = fake.person.firstName()

    const seed = getRandomSeed()

    renderAvatar({ name, seed })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(1)
    })

    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), {
      animation: true,
      backgroundColor: expect.any(Array),
      seed,
      size: AVATAR_SIZE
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

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(THREE_CALLS)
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

    const testId = fake.string.uuid()

    renderAvatar({ className: customClass, "data-testid": testId, name, radius: "xl" })

    const avatarWrapper = screen.getByTestId(testId)

    expect(avatarWrapper).toBeInTheDocument()
    expect(avatarWrapper).toHaveClass(customClass)
  })

  test("memoizes the dicebear uri and only recalculates when the name or seed changes", async (): Promise<void> => {
    const firstName = fake.person.firstName()
    const secondName = `${firstName}_${fake.lorem.word()}`

    const customSeed = getRandomSeed()

    const { rerender } = renderAvatar({ name: firstName })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(1)
    })

    rerender(<UserAvatar name={firstName} type={AvatarType.Glass} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(1)

    rerender(<UserAvatar name={secondName} type={AvatarType.Glass} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(2)

    rerender(<UserAvatar name={secondName} seed={customSeed} type={AvatarType.Glass} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(THREE_CALLS)
  })

  test("handles an empty string name gracefully without crashing", async (): Promise<void> => {
    renderAvatar({ name: EMPTY })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ seed: EMPTY }))
    })

    expect(screen.getByText("?")).toBeInTheDocument()
  })

  test("selects contrasting light text color on dark svg backgrounds", async (): Promise<void> => {
    const darkBg = "#0b1d3a"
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
    mockToString.mockReturnValue(`<svg><rect width="${AVATAR_SIZE}" height="${AVATAR_SIZE}"/></svg>`)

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
    mockToString.mockReturnValue(`<svg><rect fill="#12345" width="${AVATAR_SIZE}" height="${AVATAR_SIZE}"/></svg>`)

    const name = fake.person.firstName()

    renderAvatar({ name })

    await waitFor((): void => {
      const initial = screen.getByText(name.charAt(0).toUpperCase())

      expect(initial.style.color).toBe("var(--text-primary)")
    })
  })
})
