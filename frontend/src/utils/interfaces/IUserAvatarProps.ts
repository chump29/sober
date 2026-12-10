import { type AvatarProps, type ElementProps } from "@mantine/core"

import { type AvatarType } from "../schemas.ts"

export interface IUserAvatarProps extends AvatarProps, ElementProps<"div", keyof AvatarProps> {
  name: string
  seed?: string
  type?: AvatarType
}
