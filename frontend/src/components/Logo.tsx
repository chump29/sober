import { type JSX } from "react"

import { Group, Image, Text } from "@mantine/core"

import { env } from "../env.ts"

const Logo = (): JSX.Element => {
  const [first, rest] = env.getTitle()

  return (
    <Group align="center" gap="sm" wrap="nowrap">
      <Image alt="" h={38} src="/pwa-64x64.png" w={38} />
      <Text lh={1} size="xxl" textWrap="nowrap">
        <Text c="var(--text-primary)" fw={800} inherit={true} span={true}>
          {first}
        </Text>
        {rest.length > 0 && (
          <Text c="var(--accent-red)" fw={800} inherit={true} span={true}>
            {" "}
            {rest}
          </Text>
        )}
      </Text>
    </Group>
  )
}

export { Logo }
