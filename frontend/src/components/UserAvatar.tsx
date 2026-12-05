import { type JSX, useMemo } from "react"

import { Avatar, Box, Text } from "@mantine/core"

import { Avatar as DiceBear, Style } from "@dicebear/core/lite"
import { default as waves } from "@dicebear/styles/waves.json" with { type: "json" }

import { type IUserAvatarProps } from "../utils/interfaces/IUserAvatarProps.ts"

const style = new Style(waves)

export const UserAvatar = ({ name, ...others }: IUserAvatarProps): JSX.Element => {
  const cleanName = name.trim()

  const src = useMemo(
    (): string =>
      new DiceBear(style, {
        layerVariant: ["calm"],
        rotationVariant: ["free"],
        seed: cleanName || "User",
        size: 32
      }).toDataUri(),
    [cleanName]
  )

  return (
    <Box h={32} pos="relative" style={{ display: "inline-block" }} w={32}>
      <Avatar alt={cleanName || "User"} size={32} src={src} {...others} />
      <Text
        aria-hidden="true"
        c="var(--text-primary)"
        fw="bold"
        fz="sm"
        inset={0}
        pos="absolute"
        style={{
          alignItems: "center",
          display: "flex",
          justifyContent: "center",
          lineHeight: 1,
          pointerEvents: "none",
          textShadow: "var(--shadow-avatar)",
          userSelect: "none"
        }}>
        {cleanName.charAt(0).toUpperCase() || "?"}
      </Text>
    </Box>
  )
}
