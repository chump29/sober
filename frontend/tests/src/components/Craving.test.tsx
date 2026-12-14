// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { act, type JSX, useCallback, useEffect, useRef } from "react"

import { createTheme, MantineProvider, Modal } from "@mantine/core"
// biome-ignore lint/performance/noNamespaceImport: re-exporting real hooks
import * as mantineHooks from "@mantine/hooks"

import { type Nullable } from "@postfmly/types"

import { fireEvent, render, screen, waitFor } from "@testing-library/react"

import { type IModalProps } from "../../../src/utils/interfaces/IModalProps.ts"

interface IUseIntervalReturn {
  readonly active: boolean
  readonly start: () => void
  readonly stop: () => void
  readonly toggle: () => void
}

type MockModule = Record<string, unknown>

let activeTick: Nullable<() => void> = null

let isIntervalRunning = false

interface IMockAudioInstance {
  currentTime: number
  loop: boolean
  pause: ReturnType<typeof mock<() => void>>
  paused: boolean
  play: ReturnType<typeof mock<() => Promise<void>>>
  src: string
  volume: number
}

let latestAudio: Nullable<IMockAudioInstance> = null

const MockAudio = function MockAudio(src = ""): IMockAudioInstance {
  const instance: IMockAudioInstance = {
    currentTime: 0,
    loop: false,
    pause: mock((): void => {
      instance.paused = true
    }),
    paused: true,
    play: mock((): Promise<void> => {
      instance.paused = false

      return Promise.resolve()
    }),
    src,
    volume: 1
  }

  latestAudio = instance

  return instance
}

Object.defineProperty(globalThis, "Audio", {
  configurable: true,
  value: MockAudio,
  writable: true
})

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
const FADE_WAIT_MS = 900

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

beforeEach((): void => {
  activeTick = null

  isIntervalRunning = false

  latestAudio = null
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Craving", (): void => {
  test("does not render modal content when closed", (): void => {
    renderCraving({ isOpened: false })

    expect(screen.queryByText("Get Ready… 3")).toBeNull()
    expect(screen.queryByText("5:00")).toBeNull()
    expect(isIntervalRunning).toBe(false)
    expect(latestAudio?.play).not.toHaveBeenCalled()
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

    advanceSeconds(1)

    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
  })

  test("cycles through all four 4-second box breathing phases", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS)

    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()

    advanceSeconds(PHASE_SECONDS)

    expect(screen.getByText("Hold…")).toBeInTheDocument()
    expect(screen.getByText("4:56")).toBeInTheDocument()

    advanceSeconds(PHASE_SECONDS)

    expect(screen.getByText("Exhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("4:52")).toBeInTheDocument()

    advanceSeconds(PHASE_SECONDS)

    expect(screen.getByText("Hold…")).toBeInTheDocument()
    expect(screen.getByText("4:48")).toBeInTheDocument()

    advanceSeconds(PHASE_SECONDS)

    expect(screen.getByText("Inhale slowly…")).toBeInTheDocument()
    expect(screen.getByText("4:44")).toBeInTheDocument()
  })

  test("displays Session Complete and stops interval when 5-minute countdown finishes", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS + TOTAL_SECONDS)

    expect(isIntervalRunning).toBe(false)
    expect(await screen.findByText("Session Complete")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Paced breathing helps lower physiological stress arousal. Take a moment to check in with your body and notice any shift in tension or urge intensity."
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mute" })).toBeNull()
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

    rerenderCraving({ isOpened: false })

    expect(isIntervalRunning).toBe(false)

    rerenderCraving({ isOpened: true })

    await waitForIntervalStart()

    expect(screen.getByText("Get Ready… 3")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
  })

  test("starts ambient audio at 50% volume and toggles mute with volume slider visibility", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    expect(latestAudio?.src).toBe("/craving.mp3")
    expect(latestAudio?.loop).toBe(true)
    expect(latestAudio?.play).toHaveBeenCalledTimes(1)

    const muteButton = screen.getByRole("button", { name: "Mute" })

    const volumeSlider = screen.getByRole("slider")

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.5")

    const FIFTY_PERCENT = 0.5

    await waitFor(
      (): void => {
        expect(latestAudio?.volume).toBe(FIFTY_PERCENT)
      },
      { timeout: FADE_WAIT_MS }
    )

    fireEvent.click(muteButton)

    expect(screen.getByRole("button", { name: "Unmute" })).toBeInTheDocument()
    expect(screen.queryByRole("slider")).toBeNull()

    await waitFor(
      (): void => {
        expect(latestAudio?.volume).toBe(0)
        expect(latestAudio?.paused).toBe(true)
      },
      { timeout: FADE_WAIT_MS }
    )

    fireEvent.click(screen.getByRole("button", { name: "Unmute" }))

    expect(screen.getByRole("button", { name: "Mute" })).toBeInTheDocument()
    expect(screen.getByRole("slider")).toBeInTheDocument()
  })

  test("stops audio immediately on close and resets volume to 50% and unmuted on reopen", async (): Promise<void> => {
    const closeModal = mock((): void => undefined)

    const { rerenderCraving } = renderCraving({ close: closeModal, isOpened: true })

    await waitForIntervalStart()

    const volumeSlider = screen.getByRole("slider")

    fireEvent.keyDown(volumeSlider, { key: "ArrowRight" })

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.6")

    fireEvent.click(screen.getByRole("button", { name: "Mute" }))

    expect(screen.getByRole("button", { name: "Unmute" })).toBeInTheDocument()

    const [backButton] = screen.getAllByRole("button", { name: "Back" })

    if (!backButton) {
      throw new Error("Expected Back button")
    }

    fireEvent.click(backButton)

    rerenderCraving({ close: closeModal, isOpened: false })

    expect(latestAudio?.paused).toBe(true)
    expect(latestAudio?.volume).toBe(0)
    expect(latestAudio?.currentTime).toBe(0)

    rerenderCraving({ close: closeModal, isOpened: true })

    await waitForIntervalStart()

    expect(screen.getByRole("button", { name: "Mute" })).toBeInTheDocument()
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "0.5")
  })

  test("updates volume immediately when slider changes after fade-in completes", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    const FIFTY_PERCENT = 0.5
    const SIXTY_PERCENT = 0.6

    await waitFor(
      (): void => {
        expect(latestAudio?.volume).toBe(FIFTY_PERCENT)
      },
      { timeout: FADE_WAIT_MS }
    )

    const volumeSlider = screen.getByRole("slider")

    fireEvent.keyDown(volumeSlider, { key: "ArrowRight" })

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.6")
    expect(latestAudio?.volume).toBe(SIXTY_PERCENT)
  })

  test("pauses immediately without fading when muted while volume is already 0%", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    const FIFTY_PERCENT = 0.5

    await waitFor(
      (): void => {
        expect(latestAudio?.volume).toBe(FIFTY_PERCENT)
      },
      { timeout: FADE_WAIT_MS }
    )

    const volumeSlider = screen.getByRole("slider")

    fireEvent.keyDown(volumeSlider, { key: "Home" })

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0")
    expect(latestAudio?.volume).toBe(0)

    fireEvent.click(screen.getByRole("button", { name: "Mute" }))

    expect(latestAudio?.paused).toBe(true)
    expect(latestAudio?.volume).toBe(0)
  })
})
