import { describe, expect, mock, test } from "bun:test"

import { MantineProvider } from "@mantine/core"
import { Notifications } from "@mantine/notifications"

import { fakerEN_US as fake } from "@faker-js/faker"
import { act, renderHook, screen } from "@testing-library/react"

import { useOnlineStatus } from "../../../src/hooks/useOnlineStatus.tsx"

const wrapper = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <MantineProvider>
    <Notifications />
    {children}
  </MantineProvider>
)

describe("useOnlineStatus", (): void => {
  test("executes wrapped function when online and blocks with notification when offline", async (): Promise<void> => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true, writable: true })

    const { result } = renderHook(() => useOnlineStatus(), { wrapper })

    const action = mock((x: number): number => x * 2)

    const num = fake.number.int({ max: 100, min: 1 })

    expect(result.current.requireOnline(action)(num)).toBe(num * 2)
    expect(action).toHaveBeenCalledTimes(1)

    await act(async (): Promise<void> => {
      Object.defineProperty(navigator, "onLine", { configurable: true, value: false, writable: true })

      globalThis.dispatchEvent(new Event("offline"))

      await Promise.resolve()
    })

    expect(result.current.requireOnline(action)(num)).toBeUndefined()
    expect(action).toHaveBeenCalledTimes(1)
    expect(await screen.findByText("You are offline")).toBeInTheDocument()
  })
})
