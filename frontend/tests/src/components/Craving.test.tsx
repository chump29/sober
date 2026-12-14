// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { act, type JSX, useCallback, useEffect, useRef } from "react"

import { createTheme, MantineProvider, Modal } from "@mantine/core"
// biome-ignore lint/performance/noNamespaceImport: re-exporting real hooks
import * as mantineHooks from "@mantine/hooks"

import { fireEvent, render, screen, waitFor } from "@testing-library/react"

import { type IModalProps } from "../../../src/utils/interfaces/IModalProps.ts"

interface IUseIntervalReturn {
  readonly active: boolean
  readonly start: () => void
  readonly stop: () => void
  readonly toggle: () => void
}

type MockModule = Record<string, unknown>

let activeTick: (() => void) | null = null
let isIntervalRunning = false

mock.module(
  "@mantine/hooks",
  (): MockModule => ({
    ...mantineHooks,
    useInterval: (fn: () => void): IUseIntervalReturn => {
      const fnRef = useRef<() => void>(fn)
      fnRef.current = fn

      const start = useCallback((): void => {
        isIntervalRunning = true
        activeTick = (): void => {
          fnRef.current()
        }
      }, [])

      const stop = useCallback((): void => {
        isIntervalRunning = false
        activeTick = null
      }, [])

      const toggle = useCallback((): void => {
        if (isIntervalRunning) {
          stop()

          return
        }

        start()
      }, [start, stop])

      useEffect((): (() => void) => stop, [stop])

      return { active: isIntervalRunning, start, stop, toggle }
    }
  })
)

const { Craving }: { Craving: (props: IModalProps) => JSX.Element } = await import(
  "../../../src/components/Craving.tsx"
)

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

const renderCraving = (
  overrides: Partial<IModalProps> = {}
): { rerenderCraving: (next: Partial<IModalProps>) => void } => {
  const baseProps: IModalProps = {
    close: mock((): void => undefined),
    isOpened: false,
    ...overrides
  }

  const { rerender } = render(
    <MantineProvider theme={theme}>
      <Craving {...baseProps} />
    </MantineProvider>
  )

  return {
    rerenderCraving: (next: Partial<IModalProps>): void => {
      rerender(
        <MantineProvider theme={theme}>
          <Craving {...baseProps} {...next} />
        </MantineProvider>
      )
    }
  }
}

const READY_SECONDS = 3
const PHASE_SECONDS = 4
const TOTAL_SECONDS = 300

const waitForIntervalStart = async (): Promise<void> => {
  await waitFor((): void => {
    expect(isIntervalRunning).toBe(true)
  })
}

const tickOnce = (): void => {
  activeTick?.()
}

const advanceSeconds = (count: number): void => {
  for (let i = 0; i < count; i += 1) {
    act(tickOnce)
  }
}

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Craving", (): void => {
  beforeEach((): void => {
    activeTick = null
    isIntervalRunning = false
  })

  test("does not render modal content when closed", (): void => {
    renderCraving({ isOpened: false })

    expect(screen.queryByText("Get Ready… 3")).toBeNull()
    expect(screen.queryByText("5:00")).toBeNull()
    expect(isIntervalRunning).toBe(false)
  })

  test("counts down Get Ready phase while holding timer at 5:00", async (): Promise<void> => {
    renderCraving({ isOpened: true })
    await waitForIntervalStart()

    expect(screen.getByText("Get Ready… 3")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
    expect(screen.getByText("4s IN • 4s HOLD • 4s OUT • 4s HOLD")).toBeInTheDocument()

    advanceSeconds(1)
    expect(screen.getByText("Get Ready… 2")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()

    advanceSeconds(1)
    expect(screen.getByText("Get Ready… 1")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()

    // Ready phase completes -> first breathing phase begins at 5:00
    advanceSeconds(1)
    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
  })

  test("cycles through all four 4-second box breathing phases", async (): Promise<void> => {
    renderCraving({ isOpened: true })
    await waitForIntervalStart()

    // Finish 3s ready countdown
    advanceSeconds(READY_SECONDS)
    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()

    // +4s -> Hold
    advanceSeconds(PHASE_SECONDS)
    expect(screen.getByText("Hold…")).toBeInTheDocument()
    expect(screen.getByText("4:56")).toBeInTheDocument()

    // +4s -> Exhale slowly
    advanceSeconds(PHASE_SECONDS)
    expect(screen.getByText("Exhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("4:52")).toBeInTheDocument()

    // +4s -> Second Hold
    advanceSeconds(PHASE_SECONDS)
    expect(screen.getByText("Hold…")).toBeInTheDocument()
    expect(screen.getByText("4:48")).toBeInTheDocument()

    // +4s -> Loops back to Inhale slowly
    advanceSeconds(PHASE_SECONDS)
    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("4:44")).toBeInTheDocument()
  })

  test("displays Session Complete and stops interval when 5-minute countdown finishes", async (): Promise<void> => {
    renderCraving({ isOpened: true })
    await waitForIntervalStart()

    // Advance full 3s ready + 300s session
    advanceSeconds(READY_SECONDS + TOTAL_SECONDS)

    expect(isIntervalRunning).toBe(false)
    expect(await screen.findByText("Session Complete")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Paced breathing helps lower physiological stress arousal. Take a moment to check in with your body and notice any shift in tension or urge intensity."
      )
    ).toBeInTheDocument()
  })

  test("calls close and stops interval when Back button is clicked", async (): Promise<void> => {
    const closeModal = mock((): void => undefined)

    renderCraving({ close: closeModal, isOpened: true })
    await waitForIntervalStart()

    const [backButton] = screen.getAllByRole("button", { name: "Back" })

    if (!backButton) {
      throw new Error("Expected Back button")
    }

    fireEvent.click(backButton)

    expect(isIntervalRunning).toBe(false)
    expect(closeModal).toHaveBeenCalledTimes(1)
  })

  test("resets timer when closed and reopened", async (): Promise<void> => {
    const { rerenderCraving } = renderCraving({ isOpened: true })
    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS + PHASE_SECONDS)
    expect(screen.getByText("4:56")).toBeInTheDocument()

    // Close modal
    rerenderCraving({ isOpened: false })
    expect(isIntervalRunning).toBe(false)

    // Reopen modal
    rerenderCraving({ isOpened: true })
    await waitForIntervalStart()

    expect(screen.getByText("Get Ready… 3")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
  })
})
