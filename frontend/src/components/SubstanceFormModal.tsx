import { type JSX, type KeyboardEvent, useEffect } from "react"

import { IconCheck, IconExclamationCircle, IconPencil, IconPlus, IconX } from "@tabler/icons-react"

import { Button, Group, Modal, Stack, Text, TextInput, type TextInputProps, Tooltip } from "@mantine/core"
import { useField } from "@mantine/form"
import { showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { default as dayjs } from "dayjs"

import { DATETIME_FORMAT, EMPTY, MAX_LEN_STR } from "../constants/shared.ts"
import { MAX_SUBSTANCES, Pattern, vibrate } from "../constants/ui.ts"
import { env } from "../env.ts"
import { useAddSubstance, useUpdateSubstance } from "../hooks/mutate.ts"
import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"
import { defaultSubstance } from "../types/substances.ts"
import { handleError } from "../utils/errors.ts"
import { isDefined, titleCase } from "../utils/helpers.ts"
import { type Substance } from "../utils/schemas.ts"

const formatName = (s: string): string => titleCase(s)

const inputStyles: TextInputProps["styles"] = {
  input: {
    background: "var(--bg-login-input)",
    borderColor: "var(--border-login-input)"
  }
}

interface SubstanceFormModalProps {
  allSubstances: Optional<Substance[]>
  canAdd: boolean
  isOpened: boolean
  isRenaming: boolean
  onClose: () => void
  onSubmittingChange: (submitting: boolean) => void
  selectedSubstance: Substance
  setSelectedSubstance: (substance: Substance) => void
  user: Nullable<string>
}

const SubstanceFormModal = ({
  allSubstances,
  canAdd,
  isOpened,
  isRenaming,
  onClose,
  onSubmittingChange,
  selectedSubstance,
  setSelectedSubstance,
  user
}: SubstanceFormModalProps): JSX.Element => {
  const { isMutating: isAdding, trigger: add } = useAddSubstance(user)
  const { isMutating: isUpdating, trigger: update } = useUpdateSubstance(user)

  const isSubmitting = isAdding || isUpdating

  const { isOnline, requireOnline } = useOnlineStatus()

  useEffect((): void => {
    onSubmittingChange(isSubmitting)
  }, [isSubmitting, onSubmittingChange])

  const substanceNameField = useField<string>({
    initialValue: EMPTY,
    validateOnChange: true,
    validate: (s: string): Nullable<string> => (s.trim().length > 0 ? null : "Must enter a substance name")
  })

  const isSubmitDisabled = isSubmitting || !isDefined(substanceNameField.getValue().trim()) || !isOnline

  // biome-ignore lint/correctness/useExhaustiveDependencies: not needed
  useEffect((): void => {
    if (!isOpened) {
      return
    }

    if (isRenaming) {
      substanceNameField.setValue(selectedSubstance.name)
      substanceNameField.setError(null)
    } else {
      substanceNameField.reset()
      substanceNameField.validate().catch(handleError)
    }
  }, [isOpened, isRenaming])

  const handleClose = (): void => {
    substanceNameField.reset()
    onClose()
  }

  const hasAddedSubstance = async (substanceName: string): Promise<boolean> => {
    if (!isDefined(user)) {
      return false
    }

    const name = formatName(substanceName)

    const data = await add({
      ...defaultSubstance,
      name,
      streaks: [{ startDate: dayjs().format(DATETIME_FORMAT) }]
    } satisfies Substance)

    if (data === null) {
      const message = `Could not add substance: ${name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Add Substance Failed"
      })

      handleError(message)

      return false
    }

    setSelectedSubstance(data)

    vibrate(Pattern.Medium)

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${name} added.`,
      title: "Substance Added"
    })

    if (env.DEBUG) {
      info(`Substance added: ${name}`)
    }

    showNotification({
      color: "var(--accent-purple)",
      icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
      id: "setDate",
      message: `Choose your sober date for ${name}.`,
      title: "Set Sober Date"
    })

    return true
  }

  const isDupe = (name: string): boolean => {
    if (
      allSubstances?.some(
        (s: Substance): boolean =>
          (!isRenaming || s.id !== selectedSubstance?.id) && s.name.toLowerCase() === name.toLowerCase()
      ) === true
    ) {
      substanceNameField.setError("Substance already added")

      return true
    }

    return false
  }

  const doRename = async (name: string): Promise<void> => {
    if (!isDefined(user)) {
      return
    }

    const oldName = selectedSubstance.name

    if (name === oldName) {
      handleClose()

      return
    }

    const { id } = selectedSubstance

    const data = await update({
      ...selectedSubstance,
      name
    } satisfies Substance)

    if (data === null) {
      const message = `Could not rename ${oldName}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Rename Substance Failed"
      })

      handleError(message)

      return
    }

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${oldName} renamed to ${name}.`,
      title: "Rename Substance"
    })

    setSelectedSubstance(data)

    vibrate(Pattern.Medium)

    if (env.DEBUG) {
      info(`Renamed ID ${id} to ${name}`)
    }

    handleClose()
  }

  const handleSubmit = requireOnline(async (): Promise<void> => {
    if (isSubmitting) {
      return
    }

    const name = formatName(substanceNameField.getValue())

    if (isDupe(name)) {
      return
    }

    try {
      if (isRenaming) {
        await doRename(name)

        return
      }

      if (allSubstances === undefined) {
        return
      }

      if (!canAdd) {
        handleError(`Maximum of ${MAX_SUBSTANCES} substances reached`)

        return
      }

      const added = await hasAddedSubstance(name)
      if (!added) {
        return
      }

      handleClose()

      if (env.DEBUG) {
        info(`Added substance: ${name}`)
      }
    } catch (e: unknown) {
      handleError(new Error(`Could not add ${name}`, { cause: e }))
    }
  })

  const handleKeyDown = async (e: KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      await handleSubmit()
    }
  }

  return (
    <Modal closeOnClickOutside={!isSubmitting} closeOnEscape={!isSubmitting} onClose={handleClose} opened={isOpened}>
      <Stack gap="xl" p="md">
        <Text c="var(--text-primary)" fw="bold" size="xl">
          {isRenaming ? "Rename" : "Add"} Substance
        </Text>
        <Tooltip disabled={isSubmitting} label="Substance Name">
          <TextInput
            {...substanceNameField.getInputProps()}
            data-autofocus={true}
            disabled={isSubmitting}
            maxLength={MAX_LEN_STR}
            onKeyDown={handleKeyDown}
            placeholder="Enter substance name…"
            required={true}
            styles={inputStyles}
          />
        </Tooltip>
        <Group justify="flex-end" mt="sm">
          <Tooltip disabled={isSubmitting} label="Cancel">
            <Button
              c="var(--text-primary)"
              disabled={isSubmitting}
              leftSection={<IconX size={20} />}
              onClick={handleClose}
              style={{
                borderColor: "var(--border-default)"
              }}
              variant="outline">
              Cancel
            </Button>
          </Tooltip>
          <Tooltip disabled={isSubmitDisabled} label={isRenaming ? "Rename" : "Add"}>
            <Button
              bg="var(--gradient-add)"
              c="var(--text-dark)"
              disabled={isSubmitDisabled}
              leftSection={isRenaming ? <IconPencil size={20} /> : <IconPlus size={20} />}
              loading={isSubmitting}
              onClick={handleSubmit}>
              {isRenaming ? "Rename" : "Add"}
            </Button>
          </Tooltip>
        </Group>
      </Stack>
    </Modal>
  )
}

export { SubstanceFormModal }
