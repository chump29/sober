import { type JSX, useEffect } from "react"

import { IconCheck, IconExclamationCircle, IconTrash, IconX } from "@tabler/icons-react"

import { Button, Group, Modal, Stack, Text, Tooltip } from "@mantine/core"
import { hideNotification, showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { Pattern, vibrate } from "../constants/ui.ts"
import { env } from "../env.ts"
import { useDeleteSubstance } from "../hooks/mutate.ts"
import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"
import { defaultSubstance } from "../types/substances.ts"
import { handleError } from "../utils/errors.ts"
import { isDefined } from "../utils/helpers.ts"
import { type Substance } from "../utils/schemas.ts"

interface RemoveSubstanceModalProps {
  allSubstances: Optional<Substance[]>
  isOpened: boolean
  onClose: () => void
  onRemovingChange: (removing: boolean) => void
  selectedSubstance: Substance
  setSelectedSubstance: (substance: Substance) => void
  user: Nullable<string>
}

const RemoveSubstanceModal = ({
  allSubstances,
  isOpened,
  onClose,
  onRemovingChange,
  selectedSubstance,
  setSelectedSubstance,
  user
}: RemoveSubstanceModalProps): JSX.Element => {
  const { isMutating: isRemoving, trigger: remove } = useDeleteSubstance(user)

  const { isOnline, requireOnline } = useOnlineStatus()

  const isDisabled = isRemoving || !isOnline

  useEffect((): void => {
    onRemovingChange(isRemoving)
  }, [isRemoving, onRemovingChange])

  const handleRemove = requireOnline(async (): Promise<void> => {
    if (isRemoving || !isDefined(user)) {
      return
    }

    // in case immediately removed
    hideNotification("update")
    hideNotification("setDate")

    const { id, name } = selectedSubstance

    if (id === undefined || id === 0) {
      return
    }

    const deletedId = await remove(id)

    if (deletedId === null) {
      const message = `Could not remove ${name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Remove Failed"
      })

      handleError(message)

      return
    }

    vibrate([Pattern.Long, Pattern.Medium, Pattern.Long])

    if (env.DEBUG) {
      info(`Deleted ID ${id}`)
    }

    const remainingSubstances = (allSubstances ?? []).filter((substance: Substance): boolean => substance.id !== id)

    setSelectedSubstance(remainingSubstances[0] ?? defaultSubstance)

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${name} removed.`,
      title: "Remove Substance"
    })

    onClose()
  })

  return (
    <Modal closeOnClickOutside={!isRemoving} closeOnEscape={!isRemoving} onClose={onClose} opened={isOpened}>
      <Stack>
        <Text c="var(--text-primary)" fw="bold" size="xl">
          Remove Substance
        </Text>
        <Text c="var(--accent-red)">
          Are you sure you want to remove{" "}
          <Text c="var(--accent-cyan)" fw="bold" span={true}>
            {selectedSubstance.name}
          </Text>
          ?
        </Text>
        <Group justify="flex-end" mt="sm">
          <Tooltip disabled={isRemoving} label="Cancel">
            <Button
              c="var(--text-primary)"
              data-autofocus={true}
              disabled={isRemoving}
              leftSection={<IconX size={20} />}
              onClick={onClose}
              style={{
                borderColor: "var(--border-default)"
              }}
              variant="outline">
              Cancel
            </Button>
          </Tooltip>
          <Tooltip disabled={isDisabled} label="Remove">
            <Button
              bg="var(--gradient-remove)"
              c="var(--text-primary)"
              disabled={isDisabled}
              leftSection={<IconTrash size={20} />}
              loading={isRemoving}
              onClick={handleRemove}>
              Remove
            </Button>
          </Tooltip>
        </Group>
      </Stack>
    </Modal>
  )
}

export { RemoveSubstanceModal }
