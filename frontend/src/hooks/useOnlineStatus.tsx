import { IconWifiOff } from "@tabler/icons-react"

import { useNetwork } from "@mantine/hooks"
import { showNotification } from "@mantine/notifications"

import { type Optional } from "@postfmly/types"

interface OnlineStatus {
  isOnline: boolean
  requireOnline: <TArgs extends unknown[], TResult>(
    fn: (...args: TArgs) => TResult
  ) => (...args: TArgs) => Optional<TResult>
}

const useOnlineStatus = (): OnlineStatus => {
  const { online } = useNetwork()

  const requireOnline =
    <TArgs extends unknown[], TResult>(fn: (...args: TArgs) => TResult): ((...args: TArgs) => Optional<TResult>) =>
    (...args: TArgs): Optional<TResult> => {
      if (!online) {
        showNotification({
          color: "var(--accent-orange)",
          icon: <IconWifiOff color="var(--text-dark)" size={20} />,
          id: "offline",
          message: "Reconnect to the internet to save changes.",
          title: "You are offline"
        })

        return undefined
      }

      return fn(...args)
    }

  return { isOnline: online, requireOnline }
}

export { useOnlineStatus }
