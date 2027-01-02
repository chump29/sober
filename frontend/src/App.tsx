import { type CSSProperties, type JSX, lazy, Suspense, useCallback, useState } from "react"

import { AppShell, Center, Loader, Paper, Stack, Text } from "@mantine/core"
import { useDisclosure, useDocumentVisibility, useLocalStorage, useWindowEvent } from "@mantine/hooks"

import { type Optional } from "@postfmly/types"

import { match } from "ts-pattern"

import { version } from "../package.json" with { type: "json" }
import { AppFooter } from "./components/AppFooter.tsx"
import { AppHeader } from "./components/AppHeader.tsx"
import { AppNavbar } from "./components/AppNavbar.tsx"
import { AuthModal } from "./components/AuthModal.tsx"
import { Banner } from "./components/Banner.tsx"
import { Changelog } from "./components/Changelog.tsx"
import { LogoutModal } from "./components/LogoutModal.tsx"
import { Quote } from "./components/Quote.tsx"
import { Substances } from "./components/Substances.tsx"
import { Support } from "./components/Support.tsx"
import { EMPTY } from "./constants/shared.ts"
import { CHANGELOG_KEY, Page } from "./constants/ui.ts"
import { useAuthSession } from "./hooks/useAuthSession.tsx"
import { Home } from "./pages/Home.tsx"
import { type SharedProps } from "./types/shared.ts"
import { isDefined } from "./utils/helpers.ts"
import { VersionSchema, validate } from "./utils/schemas.ts"

const Stats = lazy(async () => import("./pages/Stats.tsx").then((m) => ({ default: m.Stats })))
const Milestones = lazy(async () => import("./pages/Milestones.tsx").then((m) => ({ default: m.Milestones })))
const Settings = lazy(async () => import("./pages/Settings.tsx").then((m) => ({ default: m.Settings })))
const Craving = lazy(async () => import("./components/Craving.tsx").then((m) => ({ default: m.Craving })))

const getPageFromHash = (): Page =>
  match(globalThis.location.hash.slice(1).toLowerCase())
    .returnType<Page>()
    .with(Page.Home, Page.Stats, Page.Milestones, Page.Settings, (p: Page) => p)
    .otherwise(() => Page.Home)

const loading: JSX.Element = (
  <Paper>
    <Center>
      <Loader color="var(--accent-red)" size="sm" type="bars" />
    </Center>
  </Paper>
)

interface StatePanelProps {
  description: string
  title: string
}

const StatePanel = ({ title, description }: StatePanelProps): JSX.Element => (
  <Paper>
    <Stack>
      <Text c="var(--accent-red)" fw="bold" size="xl" ta="center">
        {title}
      </Text>
      <Text c="var(--text-muted)" size="sm" ta="center">
        {description}
      </Text>
    </Stack>
  </Paper>
)

const appShellMainStyle: CSSProperties = {
  flexDirection: "column",
  transition: "filter 150ms ease"
}

const blurredAppShellMainStyle: CSSProperties = {
  ...appShellMainStyle,
  filter: "blur(14px)",
  userSelect: "none"
}

const App = (): JSX.Element => {
  const [page, setPage] = useState<Page>(getPageFromHash)

  const navigateToPage = useCallback((nextPage: Page): void => {
    setPage(nextPage)

    const nextHash = nextPage === Page.Home ? EMPTY : `#${nextPage.toLowerCase()}`

    const currentHash = globalThis.location.hash

    if (currentHash !== nextHash) {
      globalThis.history.pushState(
        null,
        EMPTY,
        nextHash === EMPTY ? `${globalThis.location.pathname}${globalThis.location.search}` : nextHash
      )
    }
  }, [])

  useWindowEvent("hashchange", (): void => {
    setPage(getPageFromHash())
  })

  const [openedNav, { close: closeNav, toggle: toggleNav }] = useDisclosure(false)
  const [openedLogin, { open: openLogin, close: closeLogin }] = useDisclosure(false)
  const [openedLogout, { open: openLogout, close: closeLogout }] = useDisclosure(false)
  const [openedCraving, { open: openCraving, close: closeCraving }] = useDisclosure(false)
  const [openedSupport, { open: openSupport, close: closeSupport }] = useDisclosure(false)

  const {
    allSubstances,
    fetchSubstances,
    fetchUser,
    handleLogout,
    isLoading,
    isValidating,
    loggingOut,
    selectedSubstance,
    setSelectedSubstance,
    setSoberUser,
    substances,
    user,
    validToken
  } = useAuthSession({
    onLogoutSuccess: closeLogout,
    setPage: navigateToPage
  })

  const hasSubstances = isDefined(allSubstances)

  const isValidToken = isDefined(validToken)

  const renderPage = (): JSX.Element => {
    const sharedProps = {
      allSubstances,
      selectedSubstance,
      setSelectedSubstance,
      substances,
      user: validToken ?? null
    } satisfies SharedProps

    const activePage =
      (page === Page.Stats || page === Page.Milestones) && !hasSubstances && !(isLoading || isValidating)
        ? Page.Home
        : page

    return match({ isValidToken, activePage, isLoading, isValidating, hasSubstances })
      .returnType<JSX.Element>()
      .with({ isValidToken: false }, () => (
        <StatePanel description="Please log in to continue." title="Not Logged In" />
      ))
      .with({ isLoading: true }, { hasSubstances: false, isValidating: true }, () => loading)
      .with({ activePage: Page.Settings }, () => (
        <Suspense fallback={loading}>
          <Settings {...sharedProps} />
        </Suspense>
      ))
      .with({ hasSubstances: false }, () => (
        <Paper>
          <Stack>
            <Substances {...sharedProps} isHome={true} />
            <StatePanel description="Please add a substance to continue." title="No Substances Found" />
          </Stack>
        </Paper>
      ))
      .with({ activePage: Page.Home }, () => <Home {...sharedProps} />)
      .with({ activePage: Page.Stats }, () => (
        <Suspense fallback={loading}>
          <Stats {...sharedProps} />
        </Suspense>
      ))
      .with({ activePage: Page.Milestones }, () => (
        <Suspense fallback={loading}>
          <Milestones {...sharedProps} />
        </Suspense>
      ))
      .exhaustive()
  }

  const visibility = useDocumentVisibility()

  const isPrivacyBlurred = isValidToken && visibility === "hidden"

  const [lastSeenVersion, setLastSeenVersion, removeLastSeenVersion] = useLocalStorage<string>({
    defaultValue: EMPTY,
    getInitialValueInEffect: false,
    key: CHANGELOG_KEY,
    deserialize: (data: Optional<string>): string => {
      if (!isDefined(data)) {
        return EMPTY // not set
      }

      const isValid = validate(data, VersionSchema)

      if (!isValid) {
        localStorage.removeItem(CHANGELOG_KEY) // invalid

        return EMPTY
      }

      return data
    },
    serialize: (val: string): string => val // * NOTE: do not use JSON.stringify()
  })

  const openedChangelog = isValidToken && lastSeenVersion !== version

  const handleCloseChangelog = (): void => {
    setLastSeenVersion(version)
  }

  return (
    <>
      <AuthModal
        fetchSubstances={fetchSubstances}
        fetchUser={fetchUser}
        isOpened={openedLogin}
        onAuthenticated={(token: string): void => {
          setSoberUser(token)

          closeLogin()

          navigateToPage(Page.Home)
        }}
        onClose={closeLogin}
      />
      <LogoutModal isOpened={openedLogout} loggingOut={loggingOut} onClose={closeLogout} onConfirm={handleLogout} />
      {openedCraving === true && (
        <Suspense fallback={null}>
          <Craving close={closeCraving} isOpened={openedCraving} />
        </Suspense>
      )}
      <Support close={closeSupport} isOpened={openedSupport} />
      <Changelog isOpened={openedChangelog} onClose={handleCloseChangelog} />
      <AppShell
        footer={{ height: 28 }}
        header={{ height: 60 }}
        layout="alt"
        navbar={{
          breakpoint: "sm",
          collapsed: { mobile: !openedNav },
          width: 280
        }}
        padding={0}>
        <AppNavbar
          hasSubstances={hasSubstances}
          isLoggedIn={isValidToken}
          onSelectPage={(nextPage: Page): void => {
            navigateToPage(nextPage)

            closeNav()
          }}
          page={page}
        />
        <AppHeader
          isLoggedIn={isValidToken}
          onOpenCraving={openCraving}
          onOpenLogin={openLogin}
          onOpenLogout={openLogout}
          onOpenSupport={openSupport}
          onToggleNav={toggleNav}
          openedNav={openedNav}
          user={user}
        />
        <AppShell.Main
          bg="var(--bg-primary)"
          c="var(--text-primary)"
          display="flex"
          style={isPrivacyBlurred ? blurredAppShellMainStyle : appShellMainStyle}>
          <Stack
            flex={1}
            maw={1800}
            mx="auto"
            pb="sm"
            pt={{
              base: "md",
              md: "xl"
            }}
            px={{
              base: "md",
              md: "xl"
            }}
            w="100%">
            {isValidToken && <Banner page={page} />}
            {renderPage()}
            {isValidToken && <Quote />}
          </Stack>
        </AppShell.Main>
        <AppFooter isValidToken={isValidToken} removeLastSeenVersion={removeLastSeenVersion} />
      </AppShell>
    </>
  )
}

export { App }
