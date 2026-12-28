import { type JSX } from "react"

import {
  IconChartBar,
  IconHome,
  IconPersonMindBody,
  IconSettings,
  IconStar,
  type TablerIcon
} from "@tabler/icons-react"

import { AppShell, Box, Divider, NavLink, type NavLinkProps, Stack, Text, Tooltip } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { Page } from "../constants/ui.ts"
import { titleCase } from "../utils/helpers.ts"
import { Logo } from "./Logo.tsx"

interface Nav<T> {
  icon: TablerIcon
  label: string
  value: T
}

const navItems: Readonly<Nav<Page>[]> = [
  {
    icon: IconHome,
    label: titleCase(Page.Home),
    value: Page.Home
  },
  {
    icon: IconChartBar,
    label: titleCase(Page.Stats),
    value: Page.Stats
  },
  {
    icon: IconStar,
    label: titleCase(Page.Milestones),
    value: Page.Milestones
  },
  {
    icon: IconSettings,
    label: titleCase(Page.Settings),
    value: Page.Settings
  }
]

const navLinkStyles: NavLinkProps["styles"] = {
  label: {
    fontWeight: "bold"
  }
}

interface AppNavbarProps {
  hasSubstances: boolean
  isLoggedIn: boolean
  onSelectPage: (page: Page) => void
  page: Page
}

const AppNavbar = ({ hasSubstances, isLoggedIn, onSelectPage, page }: AppNavbarProps): JSX.Element => (
  <AppShell.Navbar
    bg="var(--gradient-sidebar)"
    p="md"
    style={{
      borderRight: "1px solid var(--border-default)"
    }}>
    <Stack h="100%">
      <Logo />
      <Stack mt="lg">
        {navItems.map((item: Nav<Page>): Nullable<JSX.Element> => {
          const isHidden =
            (item.value === Page.Settings && !isLoggedIn) ||
            ((item.value === Page.Stats || item.value === Page.Milestones) && !(isLoggedIn && hasSubstances))

          if (isHidden) {
            return null
          }

          const Icon = item.icon

          const isActive = page === item.value

          return (
            <Tooltip key={item.value} label={item.label}>
              <NavLink
                active={isActive}
                bdrs={12}
                bg={isActive ? "var(--bg-active)" : "transparent"}
                c={isActive ? "var(--accent-red)" : "var(--text-secondary)"}
                // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
                className="btn-tactile nav-glow"
                data-testid={`nav-${item.value}`}
                label={item.label}
                leftSection={<Icon size={20} />}
                onClick={(): void => onSelectPage(item.value)}
                p="12px 14px"
                styles={navLinkStyles}
              />
            </Tooltip>
          )
        })}
      </Stack>
      <Box mt="auto">
        <Divider color="var(--border-default)" mb="md" />
        <Stack align="center" py="xs">
          <Box
            // biome-ignore lint/nursery/noUndeclaredClasses: https://github.com/biomejs/biome/issues/12753
            className="box-breathing">
            <IconPersonMindBody color="var(--accent-green)" size={24} />
          </Box>
          <Text c="var(--text-secondary)" size="sm" ta="center">
            This too shall pass.
          </Text>
        </Stack>
      </Box>
    </Stack>
  </AppShell.Navbar>
)

export { AppNavbar }
