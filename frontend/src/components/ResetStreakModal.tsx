import { type JSX, useEffect } from "react"

import { IconCheck, IconExclamationCircle, IconTrash, IconX } from "@tabler/icons-react"

import { Button, Group, Modal, Stack, Text, Tooltip } from "@mantine/core"
import { showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable } from "@postfmly/types"

import { Pattern, vibrate } from "../constants/ui.ts"
import { env } from "../env.ts"
import { useResetSubstance } from "../hooks/mutate.ts"
import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"
import { handleError } from "../utils/errors.ts"
import { isDefined } from "../utils/helpers.ts"
import { type Substance } from "../utils/schemas.ts"

interface ResetStreakModalProps {
  isOpened: boolean
  isUpdating: boolean
  onClose: () => void
  onResettingChange: (resetting: boolean) => void
  selectedSubstance: Substance
  setSelectedSubstance: (substance: Substance) => void
  user: Nullable<string>
}

const ResetStreakModal = ({
  isOpened,
  isUpdating,
  onClose,
  onResettingChange,
  selectedSubstance,
  setSelectedSubstance,
  user
}: ResetStreakModalProps): JSX.Element => {
  const { isMutating: isResetting, trigger: reset } = useResetSubstance(user)

  const { isOnline, requireOnline } = useOnlineStatus()

  const isDisabled = isResetting || !isOnline

  useEffect((): void => {
    onResettingChange(isResetting)
  }, [isResetting, onResettingChange])

  const handleResetStreak = requireOnline(async (): Promise<void> => {
    const { id } = selectedSubstance

    if (!isDefined(user) || id === undefined || isUpdating) {
      return
    }

    const data = await reset(id)

    if (data === null) {
      const message = `Could not reset streak for ${selectedSubstance.name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Reset Streak Failed"
      })

      handleError(message)

      return
    }

    vibrate([Pattern.Long, Pattern.Medium, Pattern.Long])

    setSelectedSubstance(data)

    onClose()

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-dark)" size={16} />,
      message: `Reset streak for ${data.name}.`,
      title: "Reset Streak"
    })

    if (env.DEBUG) {
      info(`Reset streak for ${data.name}`)
    }
  })

  return (
    <Modal closeOnClickOutside={!isUpdating} closeOnEscape={!isUpdating} onClose={onClose} opened={isOpened}>
      <Stack>
        <Text c="var(--text-primary)" fw="bold" size="xl">
          Reset Substance Streak
        </Text>
        <Text c="var(--accent-red)">
          Are you sure you want to reset streak for substance{" "}
          <Text c="var(--accent-cyan)" fw="bold" span={true}>
            {selectedSubstance.name}
          </Text>
          ?
        </Text>
        <Text c="var(--text-secondary)" size="sm">
          This will reset your sober date and all related stats to the current date and time.
        </Text>
        <Group justify="flex-end" mt="sm">
          <Tooltip disabled={isUpdating} label="Cancel">
            <Button
              c="var(--text-primary)"
              data-autofocus={true}
              disabled={isUpdating}
              leftSection={<IconX size={20} />}
              onClick={onClose}
              style={{
                borderColor: "var(--border-default)"
              }}
              variant="outline">
              Cancel
            </Button>
          </Tooltip>
          <Tooltip disabled={isDisabled} label="Reset">
            <Button
              bg="var(--gradient-remove)"
              c="var(--text-primary)"
              disabled={isDisabled}
              leftSection={<IconTrash size={20} />}
              loading={isUpdating}
              onClick={handleResetStreak}>
              Reset
            </Button>
          </Tooltip>
        </Group>
      </Stack>
    </Modal>
  )
}

export { ResetStreakModal }
