// biome-ignore-all lint/style/useComponentExportOnlyModules: mocks

import { beforeEach, describe, expect, mock, test } from "bun:test"

import { act, type JSX, useCallback, useEffect, useRef } from "react"

import { createTheme, MantineProvider, Modal } from "@mantine/core"
// biome-ignore lint/performance/noNamespaceImport: re-exporting real hooks
import * as mantineHooks from "@mantine/hooks"

import { type Nullable, type Optional } from "@postfmly/types"

import { fireEvent, render, screen, waitFor } from "@testing-library/react"

import { EMPTY } from "../../../src/constants/shared.ts"
import { Pattern } from "../../../src/constants/ui.ts"
import { type ModalProps } from "../../../src/types/ui.ts"
import { narrowOrThrow } from "../../../src/utils/helpers.ts"

const vibrateMock = mock((): boolean => true)

interface UseIntervalReturn {
  readonly active: boolean
  readonly start: () => void
  readonly stop: () => void
  readonly toggle: () => void
}

type MockModule = Record<string, unknown>

let activeTick: Nullable<() => void> = null

let isIntervalRunning = false

interface MockAudioInstance {
  currentTime: number
  pause: ReturnType<typeof mock<() => void>>
  paused: boolean
  play: ReturnType<typeof mock<() => Promise<void>>>
  preload: string
  src: string
}

interface MockGainNode {
  connect: ReturnType<typeof mock<() => void>>
  gain: {
    cancelScheduledValues: ReturnType<typeof mock<() => void>>
    linearRampToValueAtTime: ReturnType<typeof mock<(value: number, endTime: number) => void>>
    setTargetAtTime: ReturnType<typeof mock<(target: number, startTime: number, timeConstant: number) => void>>
    setValueAtTime: ReturnType<typeof mock<(value: number, startTime: number) => void>>
    value: number
  }
}

interface MockAudioContextInstance {
  close: ReturnType<typeof mock<() => Promise<void>>>
  createGain: () => MockGainNode
  createMediaElementSource: () => { connect: ReturnType<typeof mock<() => void>> }
  currentTime: number
  destination: Record<string, never>
  gainNode: Nullable<MockGainNode>
  resume: ReturnType<typeof mock<() => Promise<void>>>
  state: "running" | "suspended"
}

let latestAudio: Nullable<MockAudioInstance> = null
let latestAudioContext: Nullable<MockAudioContextInstance> = null

const MockAudio = function MockAudio(src = EMPTY): MockAudioInstance {
  const instance: MockAudioInstance = {
    currentTime: 0,
    pause: mock((): void => {
      instance.paused = true
    }),
    paused: true,
    play: mock(async (): Promise<void> => {
      instance.paused = false

      await Promise.resolve()
    }),
    preload: EMPTY,
    src
  }

  latestAudio = instance

  return instance
}

const MockAudioContext = function MockAudioContext(): MockAudioContextInstance {
  const ctx: MockAudioContextInstance = {
    close: mock(async (): Promise<void> => Promise.resolve()),
    currentTime: 0,
    destination: {},
    gainNode: null,
    resume: mock(async (): Promise<void> => {
      ctx.state = "running"

      await Promise.resolve()
    }),
    state: "suspended",
    createGain: (): MockGainNode => {
      const node: MockGainNode = {
        connect: mock((): void => undefined),
        gain: {
          cancelScheduledValues: mock((): void => undefined),
          linearRampToValueAtTime: mock((value: number): void => {
            node.gain.value = value
          }),
          setTargetAtTime: mock((target: number): void => {
            node.gain.value = target
          }),
          setValueAtTime: mock((value: number): void => {
            node.gain.value = value
          }),
          value: 1
        }
      }

      ctx.gainNode = node

      return node
    },
    createMediaElementSource: (): { connect: ReturnType<typeof mock<() => void>> } => ({
      connect: mock((): void => undefined)
    })
  }

  latestAudioContext = ctx

  return ctx
}

interface MockWakeLockSentinel {
  release: ReturnType<typeof mock<() => Promise<void>>>
  released: boolean
  type: "screen"
}

let latestWakeLock: Nullable<MockWakeLockSentinel> = null

const requestWakeLockMock = mock(async (): Promise<MockWakeLockSentinel> => {
  const sentinel: MockWakeLockSentinel = {
    release: mock(async (): Promise<void> => {
      sentinel.released = true

      await Promise.resolve()
    }),
    released: false,
    type: "screen"
  }

  latestWakeLock = sentinel

  return await Promise.resolve(sentinel)
})

Object.defineProperty(globalThis, "Audio", {
  configurable: true,
  value: MockAudio,
  writable: true
})

Object.defineProperty(globalThis, "AudioContext", {
  configurable: true,
  value: MockAudioContext,
  writable: true
})

mock.module(
  "@mantine/hooks",
  (): MockModule => ({
    ...mantineHooks,
    useInterval: (fn: () => void): UseIntervalReturn => {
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

const { Craving }: { Craving: (props: ModalProps) => JSX.Element } = await import("../../../src/components/Craving.tsx")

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
  overrides: Partial<ModalProps> = {}
): { rerenderCraving: (next: Partial<ModalProps>) => void } => {
  const baseProps: ModalProps = {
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
    rerenderCraving: (next: Partial<ModalProps>): void => {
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
    expect(isIntervalRunning).toBeTrue()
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

  latestAudioContext = null

  latestWakeLock = null

  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: { request: requestWakeLockMock },
    writable: true
  })

  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible"
  })

  Object.defineProperty(navigator, "vibrate", {
    configurable: true,
    value: vibrateMock,
    writable: true
  })
})

// biome-ignore lint/nursery/useLowercaseTestTitle: component name
describe("Craving", (): void => {
  test("does not render modal content when closed", (): void => {
    renderCraving({ isOpened: false })

    expect(screen.queryByText("Get Ready… 3")).toBeNull()
    expect(screen.queryByText("5:00")).toBeNull()
    expect(isIntervalRunning).toBeFalse()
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

    expect(isIntervalRunning).toBeFalse()
    expect(await screen.findByText("Session Complete")).toBeInTheDocument()
    expect(
      screen.getByText(
        "Paced breathing helps lower physiological stress arousal. Take a moment to check in with your body and notice any shift in tension or urge intensity."
      )
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mute" })).toBeNull()
    expect(vibrateMock).toHaveBeenCalledTimes(1)
    expect(vibrateMock).toHaveBeenCalledWith(Pattern.Short)
  })

  test("calls close and stops interval when Back button is clicked", async (): Promise<void> => {
    const closeModal = mock((): void => undefined)

    renderCraving({ close: closeModal, isOpened: true })

    await waitForIntervalStart()

    const [backButton] = screen.getAllByRole("button", { name: "Back" })

    fireEvent.click(narrowOrThrow(backButton, "Expected Back button"))

    expect(isIntervalRunning).toBeFalse()
    expect(closeModal).toHaveBeenCalledTimes(1)
  })

  test("resets timer when closed and reopened", async (): Promise<void> => {
    const { rerenderCraving } = renderCraving({ isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS + PHASE_SECONDS)

    expect(screen.getByText("4:56")).toBeInTheDocument()

    rerenderCraving({ isOpened: false })

    expect(isIntervalRunning).toBeFalse()

    rerenderCraving({ isOpened: true })

    await waitForIntervalStart()

    expect(screen.getByText("Get Ready… 3")).toBeInTheDocument()
    expect(screen.getByText("5:00")).toBeInTheDocument()
  })

  test("stays silent during Get Ready, fades in at 50% volume on start, and toggles mute smoothly", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    // Remains paused and silent during the 3-second Get Ready countdown
    expect(latestAudio?.src).toBe("/craving.m4a")
    expect(latestAudio?.play).not.toHaveBeenCalled()
    expect(latestAudioContext?.resume).not.toHaveBeenCalled()
    expect(latestAudioContext?.gainNode?.gain.value).toBe(0)

    advanceSeconds(READY_SECONDS)

    const FIFTY_PERCENT = 0.5
    const FADE_SECONDS = 1.5
    const FIVE_PERCENT = 0.05

    expect(latestAudioContext?.resume).toHaveBeenCalledTimes(1)
    expect(latestAudio?.play).toHaveBeenCalledTimes(1)
    expect(latestAudioContext?.gainNode?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(
      FIFTY_PERCENT,
      FADE_SECONDS
    )
    expect(latestAudioContext?.gainNode?.gain.value).toBe(FIFTY_PERCENT)

    const muteButton = screen.getByRole("button", { name: "Mute" })
    const volumeSlider = screen.getByRole("slider")

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.5")

    fireEvent.click(muteButton)

    expect(screen.getByRole("button", { name: "Unmute" })).toBeInTheDocument()
    expect(screen.queryByRole("slider")).toBeNull()
    expect(latestAudioContext?.gainNode?.gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 0, FIVE_PERCENT)
    expect(latestAudioContext?.gainNode?.gain.value).toBe(0)
    expect(latestAudio?.paused).toBeFalse()

    fireEvent.click(screen.getByRole("button", { name: "Unmute" }))

    expect(screen.getByRole("button", { name: "Mute" })).toBeInTheDocument()
    expect(screen.getByRole("slider")).toBeInTheDocument()
    expect(latestAudioContext?.gainNode?.gain.setTargetAtTime).toHaveBeenLastCalledWith(FIFTY_PERCENT, 0, FIVE_PERCENT)
    expect(latestAudioContext?.gainNode?.gain.value).toBe(FIFTY_PERCENT)
    expect(latestAudio?.play).toHaveBeenCalledTimes(1)
  })

  test("stops audio immediately on close and resets volume to 50% and unmuted on reopen", async (): Promise<void> => {
    const closeModal = mock((): void => undefined)

    const { rerenderCraving } = renderCraving({ close: closeModal, isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS)

    const volumeSlider = screen.getByRole("slider")

    fireEvent.keyDown(volumeSlider, { key: "ArrowRight" })

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.6")

    fireEvent.click(screen.getByRole("button", { name: "Mute" }))

    expect(screen.getByRole("button", { name: "Unmute" })).toBeInTheDocument()

    const [backButton] = screen.getAllByRole("button", { name: "Back" })

    fireEvent.click(narrowOrThrow(backButton, "Expected Back button"))

    rerenderCraving({ close: closeModal, isOpened: false })

    expect(latestAudio?.paused).toBeTrue()
    expect(latestAudio?.currentTime).toBe(0)
    expect(latestAudioContext?.gainNode?.gain.value).toBe(0)

    rerenderCraving({ close: closeModal, isOpened: true })

    await waitForIntervalStart()

    expect(screen.getByRole("button", { name: "Mute" })).toBeInTheDocument()
    expect(screen.getByRole("slider")).toHaveAttribute("aria-valuenow", "0.5")
  })

  test("updates gain smoothly when slider changes while playing", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS)

    const FIVE_PERCENT = 0.05
    const SIXTY_PERCENT = 0.6

    const volumeSlider = screen.getByRole("slider")

    fireEvent.keyDown(volumeSlider, { key: "ArrowRight" })

    expect(volumeSlider).toHaveAttribute("aria-valuenow", "0.6")
    expect(latestAudioContext?.gainNode?.gain.setTargetAtTime).toHaveBeenLastCalledWith(SIXTY_PERCENT, 0, FIVE_PERCENT)
    expect(latestAudioContext?.gainNode?.gain.value).toBe(SIXTY_PERCENT)
  })

  test("fades out and pauses audio when the 5-minute session finishes", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitForIntervalStart()

    advanceSeconds(READY_SECONDS)

    expect(latestAudio?.paused).toBeFalse()

    advanceSeconds(TOTAL_SECONDS)

    const FADE_SECONDS = 1.5

    expect(latestAudioContext?.gainNode?.gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, FADE_SECONDS)
    expect(latestAudioContext?.gainNode?.gain.value).toBe(0)

    await waitFor(
      (): void => {
        expect(latestAudio?.paused).toBeTrue()
      },
      { timeout: 2000 }
    )
  })

  test("acquires screen wake lock while active, re-acquires on visibilitychange, and releases on completion", async (): Promise<void> => {
    renderCraving({ isOpened: true })

    await waitFor((): void => {
      expect(requestWakeLockMock).toHaveBeenCalledTimes(1)
      expect(requestWakeLockMock).toHaveBeenCalledWith("screen")
    })

    const firstSentinel = latestWakeLock

    expect(firstSentinel?.released).toBeFalse()

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden"
    })

    document.dispatchEvent(new Event("visibilitychange"))

    await waitFor((): void => {
      expect(firstSentinel?.released).toBeTrue()
    })

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible"
    })

    document.dispatchEvent(new Event("visibilitychange"))

    await waitFor((): void => {
      expect(requestWakeLockMock).toHaveBeenCalledTimes(2)
    })

    advanceSeconds(READY_SECONDS + TOTAL_SECONDS)

    await waitFor((): void => {
      expect(latestWakeLock?.release).toHaveBeenCalledTimes(1)
      expect(latestWakeLock?.released).toBeTrue()
    })
  })

  test("handles wakeLock rejection, hidden visibility, and unmounting while wakeLock request is pending", async (): Promise<void> => {
    requestWakeLockMock.mockRejectedValueOnce(new Error("Wake lock denied"))

    const { rerenderCraving } = renderCraving({ isOpened: true })

    await waitFor((): void => {
      expect(requestWakeLockMock).toHaveBeenCalledTimes(1)
    })

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden"
    })

    document.dispatchEvent(new Event("visibilitychange"))

    expect(requestWakeLockMock).toHaveBeenCalledTimes(1)

    rerenderCraving({ isOpened: false })

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible"
    })

    document.dispatchEvent(new Event("visibilitychange"))

    let resolvePending: Optional<(s: MockWakeLockSentinel) => void>

    requestWakeLockMock.mockImplementationOnce(
      async (): Promise<MockWakeLockSentinel> =>
        await new Promise<MockWakeLockSentinel>((resolve): void => {
          resolvePending = resolve
        })
    )

    rerenderCraving({ isOpened: true })

    await waitFor((): void => {
      expect(requestWakeLockMock).toHaveBeenCalledTimes(2)
    })

    rerenderCraving({ isOpened: false })

    const lateSentinel: MockWakeLockSentinel = {
      release: mock(async (): Promise<void> => Promise.resolve()),
      released: false,
      type: "screen"
    }

    await act(async (): Promise<void> => {
      resolvePending?.(lateSentinel)
      await Promise.resolve()
    })

    expect(lateSentinel.release).toHaveBeenCalledTimes(1)
  })
})
