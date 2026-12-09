import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { type RenderResult, render, screen } from "@testing-library/react"

import { type IUserAvatarProps } from "../../../src/utils/interfaces/IUserAvatarProps.ts"

const mockToDataUri = mock((): string => fake.image.dataUri({ height: 32, type: "svg-uri", width: 32 }))

type MockComponent = Record<string, unknown>

const MockDiceBear = mock(
  (): MockComponent => ({
    toDataUri: mockToDataUri
  })
)

const MockStyle = mock((): MockComponent => ({ isMockStyle: true }))

mock.module("@dicebear/styles/landscape.json", (): MockComponent => ({ default: { mockStyle: true } }))

mock.module(
  "@dicebear/core/lite",
  (): MockComponent => ({
    Avatar: MockDiceBear,
    Style: MockStyle
  })
)

const { UserAvatar }: { UserAvatar: (props: IUserAvatarProps) => JSX.Element } = await import(
  "../../../src/components/UserAvatar.tsx"
) // set up mocks first

type TUserAvatarTestProps = IUserAvatarProps & {
  "data-testid"?: string
}

const renderAvatar = (props: TUserAvatarTestProps): RenderResult =>
  render(<UserAvatar {...props} />, { wrapper: MantineProvider })

beforeEach((): void => {
  MockDiceBear.mockClear()
  mockToDataUri.mockClear()
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("UserAvatar", () => {
  test("renders the avatar image with correct alt text and generated data uri", (): void => {
    const name = fake.person.firstName()

    renderAvatar({ name })

    const avatarImg = screen.getByRole("img", { name })

    expect(avatarImg).toBeInTheDocument()
    expect(avatarImg.getAttribute("src")).toStartWith("data:image/svg+xml;")
  })

  test("initializes dicebear with the correct options based on the name prop", (): void => {
    const name = fake.person.firstName()

    renderAvatar({ name })

    expect(MockDiceBear).toHaveBeenCalledTimes(1)
    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), {
      animation: true,
      backgroundColor: expect.any(Array),
      seed: name,
      size: 32
    })
  })

  test("uses custom seed prop instead of name when provided", (): void => {
    const name = fake.person.firstName()

    const seed = crypto.randomUUID().replaceAll("-", "")

    renderAvatar({ name, seed })

    expect(MockDiceBear).toHaveBeenCalledTimes(1)
    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), {
      animation: true,
      backgroundColor: expect.any(Array),
      seed,
      size: 32
    })
    expect(screen.getByText(name.charAt(0).toUpperCase())).toBeInTheDocument()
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

  test("memoizes the dicebear uri and only recalculates when the name or seed changes", (): void => {
    const firstName = fake.person.firstName()

    const secondName = `${firstName}_updated`

    const customSeed = crypto.randomUUID().replaceAll("-", "")

    const { rerender } = renderAvatar({ name: firstName })

    expect(MockDiceBear).toHaveBeenCalledTimes(1)

    rerender(<UserAvatar name={firstName} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(1)

    rerender(<UserAvatar name={secondName} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(2)

    rerender(<UserAvatar name={secondName} seed={customSeed} />)

    const TIMES = 3

    expect(MockDiceBear).toHaveBeenCalledTimes(TIMES)
  })

  test("handles an empty string name gracefully without crashing", (): void => {
    renderAvatar({ name: "" })

    const avatarImg = screen.getByRole("img", { name: "User" })

    expect(avatarImg).toBeInTheDocument()
    expect(screen.getByText("?")).toBeInTheDocument()
    expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ seed: "" }))
  })
})
