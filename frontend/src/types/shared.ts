import { type AvatarProps, type ElementProps } from "@mantine/core"

import { type Nullable, type Optional } from "@postfmly/types"

import { type AvatarType } from "../constants/ui.ts"
import { type Substance } from "../utils/schemas.ts"
import { type SubstanceDisplay } from "./substances.ts"
import { type ModalProps } from "./ui.ts"

interface SharedProps {
  allSubstances: Optional<Substance[]>
  isHome?: boolean
  selectedSubstance: Substance
  setSelectedSubstance: (data: Substance) => void
  substances: SubstanceDisplay[]
  user: Nullable<string>
}

interface CoinProps extends ModalProps {
  months: number
  open: () => void
  years: number
}

interface UserAvatarProps extends AvatarProps, ElementProps<"div", keyof AvatarProps> {
  name: string
  seed?: string
  type?: AvatarType
}

export { type CoinProps, type SharedProps, type UserAvatarProps }
