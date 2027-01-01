import "./utils/dayjs.ts"

import { MantineProvider } from "@mantine/core"
import { ModalsProvider } from "@mantine/modals"
import { Notifications } from "@mantine/notifications"

import { info } from "@postfmly/logger"

import { default as dayjs } from "dayjs"
import { createRoot } from "react-dom/client"
import { SWRConfig } from "swr"

import { App } from "./App.tsx"
import { env } from "./env.ts"
import { theme } from "./theme.ts"
import { handleError } from "./utils/errors.ts"
import { localStorageCacheProvider } from "./utils/swrCache.ts"

import "./theme.css"

if (env.DEBUG) {
  info("Debug is ON")

  info(`Timezone set to: ${dayjs.tz.guess()}`)
}

const root = document.querySelector("#root")
if (root) {
  createRoot(root).render(
    <SWRConfig
      value={{
        provider: localStorageCacheProvider,
        revalidateOnFocus: true,
        revalidateOnReconnect: true,
        isPaused: (): boolean => !navigator.onLine
      }}>
      <MantineProvider forceColorScheme="dark" theme={theme}>
        <ModalsProvider>
          <Notifications />
          <App />
        </ModalsProvider>
      </MantineProvider>
    </SWRConfig>
  )
} else {
  handleError("Could not find root element")
}
