import { type CSSProperties, type JSX, lazy, Suspense, useCallback, useEffect, useState } from "react"

import { AppShell, Center, Loader, Paper, Stack, Text } from "@mantine/core"
import { useDisclosure, useDocumentVisibility } from "@mantine/hooks"

import { match } from "ts-pattern"

import { AppFooter } from "./components/AppFooter.tsx"
import { AppHeader } from "./components/AppHeader.tsx"
import { AppNavbar } from "./components/AppNavbar.tsx"
import { AuthModal } from "./components/AuthModal.tsx"
import { Banner } from "./components/Banner.tsx"
import { LogoutModal } from "./components/LogoutModal.tsx"
import { Quote } from "./components/Quote.tsx"
import { Substances } from "./components/Substances.tsx"
import { Support } from "./components/Support.tsx"
import { Page } from "./constants/ui.ts"
import { useAuthSession } from "./hooks/useAuthSession.tsx"
import { type SharedProps } from "./types/shared.ts"
import { isDefined } from "./utils/helpers.ts"

const Home = lazy(async () => import("./pages/Home.tsx").then((m) => ({ default: m.Home })))
const Stats = lazy(async () => import("./pages/Stats.tsx").then((m) => ({ default: m.Stats })))
const Milestones = lazy(async () => import("./pages/Milestones.tsx").then((m) => ({ default: m.Milestones })))
const Settings = lazy(async () => import("./pages/Settings.tsx").then((m) => ({ default: m.Settings })))
const Craving = lazy(async () => import("./components/Craving.tsx").then((m) => ({ default: m.Craving })))

const getPageFromHash = (): Page =>
  match<string, Page>(globalThis.location.hash.slice(1).toLowerCase())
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

const App = (): JSX.Element => {
  const [page, setPage] = useState<Page>(getPageFromHash)

  const navigateToPage = useCallback((nextPage: Page): void => {
    setPage(nextPage)

    const nextHash = nextPage === Page.Home ? "" : `#${nextPage.toLowerCase()}`

    const currentHash = globalThis.location.hash

    if (currentHash !== nextHash) {
      globalThis.history.pushState(
        null,
        "",
        nextHash === "" ? `${globalThis.location.pathname}${globalThis.location.search}` : nextHash
      )
    }
  }, [])

  useEffect((): (() => void) => {
    const handleHashChange = (): void => {
      setPage(getPageFromHash())
    }

    globalThis.addEventListener("hashchange", handleHashChange)

    return (): void => {
      globalThis.removeEventListener("hashchange", handleHashChange)
    }
  }, [])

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

  const hasSubstances = allSubstances !== undefined && allSubstances.length > 0

  const renderPage = (): JSX.Element => {
    if (!isDefined(validToken)) {
      return <StatePanel description="Please log in to continue." title="Not Logged In" />
    }

    const sharedProps = {
      allSubstances,
      selectedSubstance,
      setSelectedSubstance,
      substances,
      user: validToken
    } satisfies SharedProps

    const activePage =
      (page === Page.Stats || page === Page.Milestones) && !hasSubstances && !(isLoading || isValidating)
        ? Page.Home
        : page

    switch (activePage) {
      case Page.Home: {
        if (isLoading || isValidating) {
          return loading
        }

        if (isDefined(allSubstances)) {
          return (
            <Suspense fallback={loading}>
              <Home {...sharedProps} />
            </Suspense>
          )
        }

        return (
          <Paper>
            <Stack>
              <Substances {...sharedProps} isHome={true} />
              <StatePanel description="Please add a substance to continue." title="No Substances Found" />
            </Stack>
          </Paper>
        )
      }
      case Page.Stats:
        return (
          <Suspense fallback={loading}>
            <Stats {...sharedProps} />
          </Suspense>
        )
      case Page.Milestones:
        return (
          <Suspense fallback={loading}>
            <Milestones {...sharedProps} />
          </Suspense>
        )
      case Page.Settings:
        return (
          <Suspense fallback={loading}>
            <Settings {...sharedProps} />
          </Suspense>
        )
      default:
        return <StatePanel description={`Page (${page}) not defined.`} title="Unknown Page" />
    }
  }

  const visibility = useDocumentVisibility()

  const isPrivacyBlurred = isDefined(validToken) && visibility === "hidden"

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
      <AppShell
        footer={{ height: 28 }}
        header={{ height: 60 }}
        layout="alt"
        navbar={{
          breakpoint: "sm",
          collapsed: { mobile: !openedNav },
          width: 260
        }}
        padding={0}>
        <AppNavbar
          hasSubstances={allSubstances !== undefined && allSubstances.length > 0}
          isLoggedIn={isDefined(validToken)}
          onSelectPage={(nextPage: Page): void => {
            navigateToPage(nextPage)

            closeNav()
          }}
          page={page}
        />
        <AppHeader
          isLoggedIn={isDefined(validToken)}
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
          style={{
            ...appShellMainStyle,
            filter: isPrivacyBlurred ? "blur(14px)" : undefined,
            userSelect: isPrivacyBlurred ? "none" : undefined
          }}>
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
            <Banner page={page} />
            {renderPage()}
            {isDefined(validToken) && <Quote />}
          </Stack>
        </AppShell.Main>
        <AppFooter />
      </AppShell>
    </>
  )
}

export { App }
