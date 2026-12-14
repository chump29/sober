import { type IModalProps } from "./IModalProps.ts"

export interface ICoinProps extends IModalProps {
  months: number
  open: () => void
  years: number
}
