import { type JSX } from "react"

import { IconExclamationCircle, IconLifebuoy, IconUser } from "@tabler/icons-react"

import { ActionIcon, AppShell, Avatar, Burger, Button, Group, Tooltip } from "@mantine/core"

import { type Nullable, type Optional } from "@postfmly/types"

import { Pattern, vibrate } from "../constants/ui.ts"
import { type User } from "../utils/schemas.ts"
import { UserAvatar } from "./UserAvatar.tsx"

interface AppHeaderProps {
  isLoggedIn: boolean
  onOpenCraving: () => void
  onOpenLogin: () => void
  onOpenLogout: () => void
  onOpenSupport: () => void
  onToggleNav: () => void
  openedNav: boolean
  user: Optional<Nullable<User>>
}

const AppHeader = ({
  isLoggedIn,
  onOpenCraving,
  onOpenLogin,
  onOpenLogout,
  onOpenSupport,
  onToggleNav,
  openedNav,
  user
}: AppHeaderProps): JSX.Element => {
  const handleCraving = (): void => {
    vibrate([Pattern.Short, Pattern.Long, Pattern.Short])

    onOpenCraving()
  }

  return (
    <AppShell.Header
      bg="var(--bg-secondary)"
      px="lg"
      style={{
        borderBottom: "1px solid var(--border-default)"
      }}>
      <Group h="100%" justify="space-between">
        <Group>
          <Burger color="var(--text-primary)" hiddenFrom="sm" onClick={onToggleNav} opened={openedNav} size="sm" />
          {/* * NOTE: for desktop */}
          <Tooltip label="Craving">
            <Button
              c="var(--accent-orange)"
              // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
              className="btn-pulse btn-tactile"
              leftSection={<IconExclamationCircle size={20} />}
              onClick={handleCraving}
              size="xs"
              variant="light"
              visibleFrom="sm">
              Craving
            </Button>
          </Tooltip>
          {/* * NOTE: for mobile */}
          <Tooltip label="Craving">
            <ActionIcon
              aria-label="Craving"
              c="var(--accent-orange)"
              // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
              className="btn-pulse btn-tactile"
              hiddenFrom="sm"
              ml={10}
              onClick={handleCraving}
              size="lg"
              variant="light">
              <IconExclamationCircle size={20} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Group>
          {/* * NOTE: for desktop */}
          <Tooltip label="Get Support">
            <Button
              c="var(--accent-lime)"
              // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
              className="btn-pulse btn-tactile"
              leftSection={<IconLifebuoy size={20} />}
              onClick={onOpenSupport}
              size="xs"
              style={{ animationDelay: "10s" }}
              variant="light"
              visibleFrom="sm">
              Get Support
            </Button>
          </Tooltip>
          {/* * NOTE: for mobile */}
          <Tooltip label="Get Support">
            <ActionIcon
              aria-label="Get Support"
              c="var(--accent-lime)"
              // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
              className="btn-pulse btn-tactile"
              hiddenFrom="sm"
              mr={10}
              onClick={onOpenSupport}
              size="lg"
              style={{ animationDelay: "8s" }}
              variant="light">
              <IconLifebuoy size={20} />
            </ActionIcon>
          </Tooltip>
          {isLoggedIn ? (
            <Tooltip label="Log Out">
              <UserAvatar
                // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
                className="btn-tactile"
                name={user?.name ?? "User"}
                onClick={onOpenLogout}
                seed={user?.avatarSeed ?? undefined}
                type={user?.avatarType}
              />
            </Tooltip>
          ) : (
            <Tooltip label="Log In">
              <Avatar
                // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
                className="btn-tactile"
                color="var(--text-secondary)"
                data-testid="login"
                onClick={onOpenLogin}
                size={36}>
                <IconUser size={24} />
              </Avatar>
            </Tooltip>
          )}
        </Group>
      </Group>
    </AppShell.Header>
  )
}

export { AppHeader }
