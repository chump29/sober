// cSpell: ignore squircles

import { type CSSProperties, type JSX, useMemo, useState } from "react"

import { Avatar, Box, Text } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { Avatar as DiceBear, Style } from "@dicebear/core/lite"

import { handleError } from "../utils/index.ts"
import { type IUserAvatarProps } from "../utils/interfaces/IUserAvatarProps.ts"
import { getAllColors } from "../utils/palette.ts"
import { AvatarType } from "../utils/schemas.ts"

const styles: Record<AvatarType, () => Promise<{ default: ConstructorParameters<typeof Style>[0] }>> = {
  [AvatarType.Blobs]: () => import("@dicebear/styles/blobs.json"),
  [AvatarType.Landscape]: () => import("@dicebear/styles/landscape.json"),
  [AvatarType.Loops]: () => import("@dicebear/styles/loops.json"),
  [AvatarType.Waves]: () => import("@dicebear/styles/waves.json")
}

const cache = new Map<AvatarType, Style>()

const pending = new Map<AvatarType, Promise<Style>>()

const textStyle: CSSProperties = {
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "none",
  textShadow: "var(--shadow-avatar)",
  userSelect: "none"
}

export const UserAvatar = ({ name, seed, type, ...others }: IUserAvatarProps): JSX.Element => {
  const [lastStyle, setLastStyle] = useState<Nullable<Style>>(null)

  const hasType = type !== undefined && type !== null

  const cachedStyle = hasType ? cache.get(type) : undefined

  if (hasType && !cachedStyle) {
    const existing = pending.get(type)

    if (existing === undefined) {
      const promise = styles[type]()
        .then((mod): Style => {
          const style = new Style(mod.default)

          cache.set(type, style)

          return style
        })
        .finally((): void => {
          pending.delete(type)
        })

      pending.set(type, promise)

      promise.then(setLastStyle).catch(handleError)
    } else {
      existing.then(setLastStyle).catch(handleError)
    }
  }

  const activeStyle = cachedStyle ?? lastStyle

  const cleanName = name.trim()

  const userSeed = seed ?? cleanName

  const src = useMemo((): Nullable<string> => {
    if (!activeStyle) {
      return null
    }

    return new DiceBear(activeStyle, {
      animation: true,
      backgroundColor: getAllColors(),
      seed: userSeed,
      size: 36
    }).toDataUri()
  }, [activeStyle, userSeed])

  return (
    <Box display="inline-block" h={36} pos="relative" w={36}>
      <Avatar alt={cleanName || "User"} size={36} src={src} {...others} />
      <Text
        aria-hidden="true"
        c="var(--text-primary)"
        display="flex"
        fw="bold"
        fz="sm"
        inset={0}
        lh={1}
        pos="absolute"
        style={textStyle}>
        {cleanName.charAt(0).toUpperCase() || "?"}
      </Text>
    </Box>
  )
}
