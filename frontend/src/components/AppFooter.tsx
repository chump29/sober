import { type JSX, Suspense } from "react"

import { AppShell, Box, Group, Skeleton, Text } from "@mantine/core"

import { default as useSWR } from "swr/immutable"

import { version } from "../../package.json" with { type: "json" }
import { Endpoint, HttpMethod } from "../constants/endpoints.ts"
import { fetchClient } from "../services/fetchClient.ts"
import { isDefined } from "../utils/helpers.ts"
import { type FetchClientSettings, StringSchema } from "../utils/schemas.ts"

const fetchVersion = async (): Promise<string> => {
  try {
    const data = await fetchClient(
      {
        endpoint: Endpoint.Version,
        method: HttpMethod.GET
      } satisfies FetchClientSettings,
      StringSchema
    )

    return isDefined(data) ? `v${data}` : "N/A"
  } catch {
    return "N/A"
  }
}

const ApiVersion = (): JSX.Element => {
  const { data } = useSWR(Endpoint.Version, fetchVersion, { suspense: true })

  return <>{data}</>
}

const AppFooter = (): JSX.Element => (
  <AppShell.Footer
    bg="var(--bg-secondary)"
    style={{
      borderTop: "1px solid var(--border-default)"
    }}>
    <Group gap="xs" h="100%" justify="center" wrap="nowrap">
      <Text c="var(--accent-orange)" size="xxs">
        ᓚᗢ
      </Text>
      <Text c="var(--accent-green)" size="xxs">
        〃
      </Text>
      <Text c="var(--accent-blue)" size="xxs">
        <Box c="var(--text-secondary)" component="sup">
          UI
        </Box>{" "}
        v{version}
      </Text>
      <Text c="var(--accent-green)" size="xxs">
        〃
      </Text>
      <Text c="var(--accent-red)" size="xxs">
        &copy; 2026 postfmly
      </Text>
      <Text c="var(--accent-green)" size="xxs">
        〃
      </Text>
      <Text c="var(--accent-blue)" component="div" size="xxs">
        <Box c="var(--text-secondary)" component="sup">
          API
        </Box>{" "}
        <Suspense fallback={<Skeleton display="inline-block" height={10} width={24} />}>
          <ApiVersion />
        </Suspense>
      </Text>
      <Text c="var(--accent-green)" size="xxs">
        〃
      </Text>
      <Text c="var(--accent-orange)" size="xxs">
        𑄝ᓗ
      </Text>
    </Group>
  </AppShell.Footer>
)

export { AppFooter }
