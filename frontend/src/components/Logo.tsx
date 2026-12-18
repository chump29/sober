import { type JSX } from "react"

import { Group, Image, Text } from "@mantine/core"

import { env } from "../env.ts"

const spaceRegex = /\s+/v

const Logo = (): JSX.Element => {
  const [first, ...rest] = env.TITLE.trim().split(spaceRegex)
  const second = rest.join(" ")

  return (
    <Group gap="sm" wrap="nowrap">
      <Image alt="" h={36} src="/sober.webp" w={36} />
      <Text size="xxl" textWrap="nowrap">
        <Text c="var(--text-primary)" fw="bold" span={true}>
          {first}
        </Text>
        {second.length > 0 && (
          <>
            {" "}
            <Text c="var(--accent-red)" fw="bold" span={true}>
              {second}
            </Text>
          </>
        )}
      </Text>
    </Group>
  )
}

export { Logo }
