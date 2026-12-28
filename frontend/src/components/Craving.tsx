// cSpell: ignore allister,martaindale,psychoneuroendocrinology
// cSpell: ignore fdkaac,movflags,faststart,ffprobe,noprint,nokey

import { type CSSProperties, type JSX, useEffect, useRef, useState } from "react"

import { IconArrowBack, IconVolume, IconVolumeOff } from "@tabler/icons-react"

import { ActionIcon, Box, Button, Center, Modal, Slider, Stack, Text, Tooltip, Transition } from "@mantine/core"
import { useCounter, useInterval } from "@mantine/hooks"

import { type NonEmptyArray, type Nullable, type Optional } from "@postfmly/types"

import { parse as ms } from "@lukeed/ms"
import { default as dayjs } from "dayjs"

import { ONE_SECOND_IN_MS } from "../constants/shared.ts"
import { Pattern, vibrate } from "../constants/ui.ts"
import { type ModalProps } from "../types/ui.ts"
import { narrowOrThrow } from "../utils/helpers.ts"

/*
 * McAllister, M. J., Martaindale, M. H., Sutton, N., & Andersen, J. P. (2026).
 * Box breathing and prolonged exhalation reduces markers of physiological stress reactivity
 * in response to a virtual trier social stress test.
 * Comprehensive Psychoneuroendocrinology, 27, 100360.
 * https://doi.org/10.1016/j.cpnec.2026.100360
 */

interface Phase {
  label: string
  opacity: number
  scale: number
}

const PHASES: Readonly<NonEmptyArray<Phase>> = [
  { label: "Inhale slowly…", opacity: 1, scale: 1.25 },
  { label: "Hold…", opacity: 0.75, scale: 1.25 },
  { label: "Exhale slowly…", opacity: 1, scale: 0.9 },
  { label: "Hold…", opacity: 0.55, scale: 0.9 }
]

const DEFAULT_OPACITY = 0.75

const READY_SECONDS = 3
const PHASE_SECONDS = 4
const SESSION_MINUTES = 5
const TOTAL_SECONDS: number = SESSION_MINUTES * 60
const INITIAL_SECONDS: number = TOTAL_SECONDS + READY_SECONDS

const formatTime = (s: number): string => dayjs.duration(s, "seconds").format("m:ss")

const labelStyle: CSSProperties = {
  transition: "opacity 1000ms ease-in-out",
  zIndex: 1
}

const transitionStyle: CSSProperties = {
  transition: "transform 4000ms ease-in-out"
}

const activePointerStyle: CSSProperties = {
  pointerEvents: "auto"
}

const inactivePointerStyle: CSSProperties = {
  pointerEvents: "none"
}

const Back = ({ close }: { close: () => void }): JSX.Element => (
  <Tooltip label="Back">
    <Button c="var(--accent-cyan)" leftSection={<IconArrowBack size={20} />} onClick={close} size="xs" variant="light">
      Back
    </Button>
  </Tooltip>
)

const clampVolume = (value: number): number => Math.min(1, Math.max(0, value))

const FADE_DURATION_MS = ms("1.5s")
const FADE_DURATION_SECONDS: number = FADE_DURATION_MS / ONE_SECOND_IN_MS
const VOLUME_SMOOTHING_SECONDS = 0.05

const DEFAULT_VOLUME = 0.5

const nop = (): undefined => undefined // ignore errors

// ^ from https://pixabay.com/music/meditationspiritual-meditation-background-589188/
// * sudo apt install -y fdkaac \
// *   && ffmpeg -i craving.mp3 -ac 1 -ar 22050 -f wav - | fdkaac -I -p 2 -b 20000 -o craving.m4a - \
// *   && ffmpeg -i craving.m4a -c copy -movflags +faststart craving-fast.m4a && mv craving-fast.m4a craving.m4a
// * ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 craving.m4a
const AUDIO_FILE = "/craving.m4a" // 307.246984s

interface AmbientAudioOptions {
  isMuted: boolean
  isOpened: boolean
  isStarted: boolean
  src: string
  volume: number
}

interface AudioEngine {
  audio: HTMLAudioElement
  ctx: AudioContext
  gain: GainNode
}

const useAmbientAudio = ({ src, isOpened, isStarted, isMuted, volume }: AmbientAudioOptions): void => {
  const engineRef = useRef<Nullable<AudioEngine>>(null)
  const targetGainRef = useRef<number>(isMuted ? 0 : clampVolume(volume))
  const isStartedRef = useRef<boolean>(isStarted)

  useEffect((): void => {
    targetGainRef.current = isMuted ? 0 : clampVolume(volume)
  }, [isMuted, volume])

  useEffect((): void => {
    isStartedRef.current = isStarted
  }, [isStarted])

  useEffect((): (() => void) => {
    const audio = new Audio(src)
    audio.preload = "auto"

    const ctx = new AudioContext()
    const source = ctx.createMediaElementSource(audio)
    const gain = ctx.createGain()

    gain.gain.value = 0
    source.connect(gain)
    gain.connect(ctx.destination)

    engineRef.current = { audio, ctx, gain }

    return (): void => {
      audio.pause()
      audio.src = ""

      ctx.close().catch(nop)

      engineRef.current = null
    }
  }, [src])

  useEffect((): void => {
    const engine = engineRef.current

    if (engine === null || isOpened) {
      return
    }

    const { audio, ctx, gain } = engine

    audio.pause()
    audio.currentTime = 0

    gain.gain.cancelScheduledValues(ctx.currentTime)
    gain.gain.setValueAtTime(0, ctx.currentTime)
  }, [isOpened])

  useEffect((): Optional<() => void> => {
    const engine = engineRef.current

    if (engine === null) {
      return
    }

    const { audio, ctx, gain } = engine

    const now = ctx.currentTime

    gain.gain.cancelScheduledValues(now)

    if (isStarted) {
      if (ctx.state === "suspended") {
        ctx.resume().catch(nop)
      }

      audio.play().catch(nop)

      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(targetGainRef.current, now + FADE_DURATION_SECONDS)

      return
    }

    if (audio.paused) {
      return
    }

    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + FADE_DURATION_SECONDS)

    const pauseTimer = globalThis.setTimeout((): void => {
      audio.pause()
    }, FADE_DURATION_MS)

    return (): void => globalThis.clearTimeout(pauseTimer)
  }, [isStarted])

  useEffect((): void => {
    const engine = engineRef.current

    if (engine !== null && isStartedRef.current) {
      const { ctx, gain } = engine

      const nextGain = isMuted ? 0 : clampVolume(volume)

      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(nextGain, ctx.currentTime, VOLUME_SMOOTHING_SECONDS)
    }
  }, [isMuted, volume])
}

const useWakeLock = (isActive: boolean): void => {
  useEffect((): Optional<() => void> => {
    if (!(isActive && "wakeLock" in navigator)) {
      return
    }

    let isCancelled = false

    let sentinel: Nullable<WakeLockSentinel> = null

    const setSentinel = (next: Nullable<WakeLockSentinel>): void => {
      sentinel = next
    }

    const acquire = async (): Promise<void> => {
      if (sentinel !== null) {
        return
      }

      try {
        const nextSentinel = await navigator.wakeLock.request("screen")

        if (isCancelled) {
          nextSentinel.release().catch(nop)

          return
        }

        setSentinel(nextSentinel)
      } catch {
        // * NOTE: Ignore if battery saver or OS policy denies wake lock
      }
    }

    const handleVisibilityChange = (): void => {
      if (document.visibilityState === "visible") {
        setSentinel(null)

        acquire().catch(nop)
      }
    }

    acquire().catch(nop)

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return (): void => {
      isCancelled = true

      document.removeEventListener("visibilitychange", handleVisibilityChange)

      if (sentinel !== null) {
        sentinel.release().catch(nop)

        setSentinel(null)
      }
    }
  }, [isActive])
}

const MAX_VOLUME = 100

interface AudioControlsProps {
  isMuted: boolean
  onToggleMute: () => void
  onVolumeChange: (value: number) => void
  volume: number
}

const AudioControls = ({ isMuted, onToggleMute, onVolumeChange, volume }: AudioControlsProps): JSX.Element => {
  const label = isMuted ? "Unmute" : "Mute"

  return (
    <Stack align="center" gap="xs" left={-10} pos="absolute" style={{ zIndex: 2 }} top={-10}>
      <Tooltip label={label} position="right">
        <ActionIcon aria-label={label} c="var(--accent-cyan)" onClick={onToggleMute} variant="subtle">
          {isMuted ? <IconVolumeOff size={20} /> : <IconVolume size={20} />}
        </ActionIcon>
      </Tooltip>
      {!isMuted && (
        <Slider
          aria-label="Volume"
          label={(val: number): string => `${Math.round(val * MAX_VOLUME)}%`}
          max={1}
          min={0}
          onChange={onVolumeChange}
          step={0.1}
          value={volume}
          w={44}
        />
      )}
    </Stack>
  )
}

const Craving = ({ close, isOpened }: ModalProps): JSX.Element => {
  const [isMuted, setIsMuted] = useState<boolean>(false)
  const [volume, setVolume] = useState<number>(DEFAULT_VOLUME)

  const [seconds, counter] = useCounter(INITIAL_SECONDS, { min: 0 })

  const isReady = seconds > TOTAL_SECONDS
  const isFinished = seconds === 0

  useAmbientAudio({
    src: AUDIO_FILE,
    isOpened,
    isStarted: isOpened && !isReady && !isFinished,
    isMuted,
    volume
  })

  useWakeLock(isOpened && !isFinished)

  const sessionSeconds = Math.min(seconds, TOTAL_SECONDS)
  const elapsed = TOTAL_SECONDS - sessionSeconds
  const phaseIndex = Math.floor(elapsed / PHASE_SECONDS) % PHASES.length
  const currentPhase = narrowOrThrow(PHASES[phaseIndex])

  const currentScale = isReady ? 1 : currentPhase.scale

  const currentLabel = isReady ? `Get Ready… ${seconds - TOTAL_SECONDS}` : currentPhase.label

  const currentOpacity = isReady ? DEFAULT_OPACITY : currentPhase.opacity

  const { start, stop } = useInterval((): void => {
    counter.decrement()
  }, ONE_SECOND_IN_MS)

  const handleClose = (): void => {
    stop()

    setIsMuted(false)

    setVolume(DEFAULT_VOLUME)

    close()
  }

  const handleToggleMute = (): void => setIsMuted((isMute: boolean): boolean => !isMute)

  useEffect((): Optional<() => void> => {
    if (!isOpened) {
      stop()

      return
    }

    counter.reset()

    start()

    return stop // cleanup
  }, [counter.reset, isOpened, start, stop])

  useEffect((): void => {
    if (isFinished) {
      vibrate(Pattern.Short)

      stop()
    }
  }, [isFinished, stop])

  return (
    <Modal onClose={handleClose} opened={isOpened} overlayProps={{ backgroundOpacity: 1 }} size="sm">
      <Box mih={448} mx={{ base: "xs", sm: "md" }} pos="relative" pt={56}>
        {!isFinished && (
          <AudioControls isMuted={isMuted} onToggleMute={handleToggleMute} onVolumeChange={setVolume} volume={volume} />
        )}
        <Transition duration={500} keepMounted={true} mounted={!isFinished} transition="fade">
          {(styles: CSSProperties): JSX.Element => (
            <Stack
              align="center"
              gap="xl"
              justify="center"
              style={{ ...styles, ...(isFinished ? inactivePointerStyle : activePointerStyle) }}>
              <Center h={240} mb="md" pos="relative" w={240}>
                <Box
                  bd="1px solid var(--border-craving)"
                  bdrs="50%"
                  bg="var(--bg-craving-outer)"
                  inset={0}
                  pos="absolute"
                  style={{ transform: `scale(${currentScale})`, ...transitionStyle }}
                />
                <Box
                  bdrs="50%"
                  bg="var(--bg-craving-inner)"
                  inset={24}
                  pos="absolute"
                  style={{ transform: `scale(${currentScale})`, ...transitionStyle }}
                />
                <Text
                  aria-live="polite"
                  c="var(--text-primary)"
                  fw={300}
                  lts={0.5}
                  size="lg"
                  style={{ ...labelStyle, opacity: currentOpacity }}>
                  {currentLabel}
                </Text>
              </Center>
              <Stack align="center" gap="lg">
                <Text
                  c="var(--text-secondary)"
                  fw={200}
                  fz={42}
                  lh={1}
                  lts={4}
                  style={{
                    fontVariantNumeric: "tabular-nums"
                  }}>
                  {formatTime(sessionSeconds)}
                </Text>
                <Text c="var(--text-muted)" fz="xxs" lts={1.25} ta="center">
                  4s IN • 4s HOLD • 4s OUT • 4s HOLD
                </Text>
                <Back close={handleClose} />
              </Stack>
            </Stack>
          )}
        </Transition>
        <Transition duration={600} enterDelay={250} keepMounted={true} mounted={isFinished} transition="fade">
          {(styles: CSSProperties): JSX.Element => (
            <Center
              inset={0}
              pos="absolute"
              style={{ ...styles, ...(isFinished ? activePointerStyle : inactivePointerStyle) }}>
              <Stack align="center" gap="md" maw={320} ta="center">
                <Text c="var(--accent-green)" fw={300} size="xl">
                  Session Complete
                </Text>
                <Text c="var(--text-secondary)" size="sm">
                  Paced breathing helps lower physiological stress arousal. Take a moment to check in with your body and
                  notice any shift in tension or urge intensity.
                </Text>
                <Back close={handleClose} />
              </Stack>
            </Center>
          )}
        </Transition>
      </Box>
    </Modal>
  )
}

export { Craving }
