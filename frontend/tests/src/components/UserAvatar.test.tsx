import { beforeEach, describe, expect, mock, test } from "bun:test"

import { type JSX } from "react"

import { MantineProvider } from "@mantine/core"

import { fakerEN_US as fake } from "@faker-js/faker"
import { type RenderResult, render, screen, waitFor } from "@testing-library/react"

import { type IUserAvatarProps } from "../../../src/utils/interfaces/IUserAvatarProps.ts"
import { AvatarType } from "../../../src/utils/schemas.ts"

const mockToDataUri = mock((): string => fake.image.dataUri({ height: 36, type: "svg-uri", width: 36 }))

type MockComponent = Record<string, unknown>

const MockDiceBear = mock(
  (): MockComponent => ({
    toDataUri: mockToDataUri
  })
)

const MockStyle = mock((): MockComponent => ({ isMockStyle: true }))

mock.module("@dicebear/styles/blobs.json", (): MockComponent => ({ default: { mockStyle: "blobs" } }))
mock.module("@dicebear/styles/landscape.json", (): MockComponent => ({ default: { mockStyle: "landscape" } }))
mock.module("@dicebear/styles/loops.json", (): MockComponent => ({ default: { mockStyle: "loops" } }))
mock.module("@dicebear/styles/waves.json", (): MockComponent => ({ default: { mockStyle: "waves" } }))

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
  render(<UserAvatar type={AvatarType.Landscape} {...props} />, { wrapper: MantineProvider })

beforeEach((): void => {
  MockDiceBear.mockClear()
  mockToDataUri.mockClear()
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
        <UserAvatar name={name} type={AvatarType.Blobs} />
        <UserAvatar name={name} type={AvatarType.Blobs} />
      </MantineProvider>
    )

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledTimes(2)
    })

    rerender(
      <MantineProvider>
        <UserAvatar name={name} type={AvatarType.Loops} />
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

    rerender(<UserAvatar name={firstName} type={AvatarType.Landscape} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(1)

    rerender(<UserAvatar name={secondName} type={AvatarType.Landscape} />)

    expect(MockDiceBear).toHaveBeenCalledTimes(2)

    rerender(<UserAvatar name={secondName} seed={customSeed} type={AvatarType.Landscape} />)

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

  test.each(Object.values(AvatarType))("loads style %s", async (type: AvatarType): Promise<void> => {
    const name = fake.person.firstName()

    render(<UserAvatar name={name} type={type} />, { wrapper: MantineProvider })

    await waitFor((): void => {
      expect(MockDiceBear).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ seed: name }))
    })
  })
})
