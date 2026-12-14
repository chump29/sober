// cSpell: ignore allister,martaindale,psychoneuroendocrinology

import { type CSSProperties, type JSX, useEffect } from "react"

import { IconArrowBack } from "@tabler/icons-react"

import { Box, Button, Center, Group, Modal, Stack, Text, Tooltip, Transition } from "@mantine/core"
import { useCounter, useInterval } from "@mantine/hooks"

import { default as dayjs } from "dayjs"

import { ONE_SECOND_IN_MS } from "../utils/index.ts"
import { type IModalProps } from "../utils/interfaces/IModalProps.ts"
import { type IPhase } from "../utils/interfaces/IPhase.ts"

/*
 * McAllister, M. J., Martaindale, M. H., Sutton, N., & Andersen, J. P. (2026).
 * Box breathing and prolonged exhalation reduces markers of physiological stress reactivity
 * in response to a virtual trier social stress test.
 * Comprehensive Psychoneuroendocrinology, 27, 100360.
 * https://doi.org/10.1016/j.cpnec.2026.100360
 */

const PHASES: readonly [IPhase, ...IPhase[]] = [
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

export const Craving = ({ close, isOpened }: IModalProps): JSX.Element => {
  const [seconds, counter] = useCounter(INITIAL_SECONDS, { min: 0 })

  const isReady = seconds > TOTAL_SECONDS

  const isFinished = seconds === 0

  const sessionSeconds = Math.min(seconds, TOTAL_SECONDS)
  const elapsed = TOTAL_SECONDS - sessionSeconds
  const phaseIndex = Math.floor(elapsed / PHASE_SECONDS) % PHASES.length
  const currentPhase = PHASES[phaseIndex] ?? PHASES[0]

  const currentScale = isReady ? 1 : currentPhase.scale

  const currentLabel = isReady ? `Get Ready… ${seconds - TOTAL_SECONDS}` : currentPhase.label

  const currentOpacity = isReady ? DEFAULT_OPACITY : currentPhase.opacity

  const { start, stop } = useInterval((): void => {
    counter.decrement()
  }, ONE_SECOND_IN_MS)

  useEffect((): (() => void) | undefined => {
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
      stop()
    }
  }, [isFinished, stop])

  const handleClose = (): void => {
    stop()

    close()
  }

  return (
    <Modal
      onClose={handleClose}
      opened={isOpened}
      overlayProps={{ backgroundOpacity: 1 }}
      size="sm"
      transitionProps={{ onEntered: start }}>
      <Box mih={390} mx="lg" pos="relative" pt="lg">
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
                <Group justify="center">
                  <Back close={handleClose} />
                </Group>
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
