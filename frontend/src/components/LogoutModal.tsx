import { type JSX } from "react"

import { IconLogout, IconX } from "@tabler/icons-react"

import { Button, Group, Modal, Stack, Text, Tooltip } from "@mantine/core"

import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"

interface LogoutModalProps {
  isOpened: boolean
  loggingOut: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}

const LogoutModal = ({ isOpened, loggingOut, onClose, onConfirm }: LogoutModalProps): JSX.Element => {
  const { isOnline } = useOnlineStatus()

  return (
    <Modal closeOnClickOutside={!loggingOut} closeOnEscape={!loggingOut} onClose={onClose} opened={isOpened}>
      <Stack>
        <Text c="var(--text-primary)" fw="bold" size="xl">
          Log out
        </Text>
        <Text c="var(--accent-red)">Are you sure you want to log out?</Text>
        <Group justify="flex-end">
          <Tooltip disabled={loggingOut} label="Cancel">
            <Button
              c="var(--text-primary)"
              data-autofocus={true}
              disabled={loggingOut}
              leftSection={<IconX size={20} />}
              onClick={onClose}
              style={{
                borderColor: "var(--border-default)"
              }}
              variant="outline">
              Cancel
            </Button>
          </Tooltip>
          <Tooltip disabled={loggingOut || !isOnline} label="Log Out">
            <Button
              bg="var(--gradient-remove)"
              c="var(--text-primary)"
              disabled={loggingOut || !isOnline}
              leftSection={<IconLogout size={20} />}
              loading={loggingOut}
              onClick={onConfirm}>
              Log Out
            </Button>
          </Tooltip>
        </Group>
      </Stack>
    </Modal>
  )
}

export { LogoutModal }
