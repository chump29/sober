import { type CSSProperties, type JSX, useEffect, useMemo, useState } from "react"

import { Avatar, Box, Text } from "@mantine/core"

import { type Nullable } from "@postfmly/types"

import { Avatar as DiceBear, Style } from "@dicebear/core/lite"
import { colord, extend } from "colord"
import { default as a11yPlugin } from "colord/plugins/a11y"
import { default as mixPlugin } from "colord/plugins/mix"

import { AvatarType } from "../constants/ui.ts"
import { type UserAvatarProps } from "../types/shared.ts"
import { handleError } from "../utils/errors.ts"
import { isDefined } from "../utils/helpers.ts"
import { getAllColors } from "../utils/palette.ts"

extend([a11yPlugin, mixPlugin])

type StyleConfig = ConstructorParameters<typeof Style>[0]

interface StyleModule {
  default: StyleConfig
}

const styles: Record<AvatarType, () => Promise<StyleModule>> = {
  [AvatarType.Glass]: async () => import("@dicebear/styles/glass.json"),
  [AvatarType.Landscape]: async () => import("@dicebear/styles/landscape.json"),
  [AvatarType.Waves]: async () => import("@dicebear/styles/waves.json")
}

const cache = new Map<AvatarType, Style>()

interface Cache {
  style: Style
  type: AvatarType
}

const pending = new Map<AvatarType, Promise<Style>>()

const textStyle: CSSProperties = {
  alignItems: "center",
  justifyContent: "center",
  pointerEvents: "none",
  userSelect: "none"
}

const FALLBACK_COLOR = "var(--text-primary)"

const RE_FIRST_COLOR = /(?:fill|stop-color)="(?<color>#[0-9a-f]{3,8}|rgb\([^)]+\))"/iu

const DARK = "#00152c" // --text-dark
const LIGHT = "#f3f7ff" // --text-primary

const MIX = 0.92

interface AvatarState {
  color: string
  src: Nullable<string>
}

const getTextColor = (svg: string): string => {
  const raw = RE_FIRST_COLOR.exec(svg)?.groups?.["color"]

  if (!isDefined(raw)) {
    return FALLBACK_COLOR
  }

  const base = colord(raw)

  if (!base.isValid()) {
    return FALLBACK_COLOR
  }

  const darkOrLight = base.isLight() ? DARK : LIGHT

  const tinted = base.mix(darkOrLight, MIX)

  return tinted.isReadable(base, { level: "AAA", size: "normal" }) ? tinted.toHex() : darkOrLight
}

const loadStyle = (type: AvatarType): Promise<Style> => {
  const existing = pending.get(type)

  if (existing !== undefined) {
    return existing
  }

  const promise = (async (): Promise<Style> => {
    try {
      const mod: StyleModule = await styles[type]()

      const style = new Style(mod.default)

      cache.set(type, style)

      return style
    } finally {
      pending.delete(type)
    }
  })()

  pending.set(type, promise)

  return promise
}

const UserAvatar = ({ name, seed, type, ...others }: UserAvatarProps): JSX.Element => {
  const [loadedStyle, setLoadedStyle] = useState<Nullable<Cache>>(null)

  const hasType = type !== undefined && type !== null

  const cachedStyle = hasType ? cache.get(type) : undefined

  useEffect((): (() => void) | undefined => {
    if (!hasType || cachedStyle !== undefined) {
      return undefined
    }

    let isMounted = true

    const fetchStyle = async (): Promise<void> => {
      try {
        const style = await loadStyle(type)

        if (isMounted) {
          setLoadedStyle({ type, style })
        }
      } catch (error: unknown) {
        handleError(error)
      }
    }

    fetchStyle().catch(handleError)

    return (): void => {
      isMounted = false
    }
  }, [cachedStyle, hasType, type])

  const activeStyle = useMemo((): Nullable<Style> => {
    if (!hasType) {
      return null
    }

    if (cachedStyle !== undefined) {
      return cachedStyle
    }

    return loadedStyle?.type === type ? loadedStyle.style : null
  }, [cachedStyle, hasType, loadedStyle, type])

  const cleanName = name.trim()

  const userSeed = seed ?? cleanName

  const { color, src } = useMemo((): AvatarState => {
    if (activeStyle === null) {
      return { color: FALLBACK_COLOR, src: null }
    }

    const avatar = new DiceBear(activeStyle, {
      animation: true,
      backgroundColor: getAllColors(),
      seed: userSeed,
      size: 36
    })

    return {
      color: getTextColor(avatar.toString()),
      src: avatar.toDataUri()
    } satisfies AvatarState
  }, [activeStyle, userSeed])

  return (
    <Box display="inline-block" h={36} pos="relative" w={36}>
      <Avatar alt={isDefined(cleanName) ? cleanName : "User"} size={36} src={src} {...others} />
      <Text
        aria-hidden="true"
        c={color}
        display="flex"
        fw="bold"
        fz="sm"
        inset={0}
        lh={1}
        pos="absolute"
        style={textStyle}>
        {isDefined(cleanName) ? cleanName.charAt(0).toUpperCase() : "?"}
      </Text>
    </Box>
  )
}

export { UserAvatar }
