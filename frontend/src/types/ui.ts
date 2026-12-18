interface ModalProps {
  close: () => void
  isOpened: boolean
}

interface SelectDisplay {
  label: string
  value: number
}

interface SelectOption {
  label: string
  value: string
}

export { type ModalProps, type SelectDisplay, type SelectOption }
