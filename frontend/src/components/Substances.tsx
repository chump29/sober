import { type CSSProperties, type JSX, type KeyboardEvent, useState } from "react"

import {
  IconCheck,
  IconExclamationCircle,
  IconGlassFull,
  IconMinus,
  IconPencil,
  IconPlus,
  IconTrash,
  IconX
} from "@tabler/icons-react"

import {
  Button,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  type SegmentedControlProps,
  Stack,
  Text,
  TextInput,
  type TextInputProps,
  ThemeIcon,
  Tooltip
} from "@mantine/core"
import { useField } from "@mantine/form"
import { useDisclosure, useLongPress, useMediaQuery } from "@mantine/hooks"
import { hideNotification, showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable } from "@postfmly/types"

import { titleCase } from "title-case"

import { env } from "../env.ts"
import { useAddSubstance, useDeleteSubstance, useUpdateSubstance } from "../hooks/mutate.ts"
import { handleError, isDefined, MAX_SUBSTANCES } from "../utils/index.ts"
import { defaultSubstance, type ISubstance } from "../utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../utils/interfaces/ISubstancesProps.ts"
import { DATETIME_FORMAT, MAX_LEN_STR } from "../utils/schemas.ts"

import "./Substances.css"
import dayjs from "dayjs"

const spaceRegex = /\s+/gv

const formatName = (s: string): string => titleCase(s.trim().replace(spaceRegex, " "))

const inputStyles: TextInputProps["styles"] = {
  input: {
    background: "var(--bg-login-input)",
    borderColor: "var(--border-login-input)"
  }
}

const segmentStyle: CSSProperties = {
  userSelect: "none",
  WebkitTouchCallout: "none"
}

const segmentStyles: SegmentedControlProps["styles"] = {
  indicator: {
    background: "var(--gradient-primary)"
  },
  root: {
    background: "var(--bg-substances)",
    border: "1px solid var(--border-default)",
    padding: 2
  }
}

export const Substances = ({
  allSubstances,
  isHome = false,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: ISubstancesProps): JSX.Element => {
  const [openedAdd, { open: openAdd, close: closeAdd }] = useDisclosure(false)
  const [openedRemove, { open: openRemove, close: closeRemove }] = useDisclosure(false)

  const { isMutating: isAdding, trigger: add } = useAddSubstance(user)
  const { isMutating: isUpdating, trigger: update } = useUpdateSubstance(user)
  const { isMutating: isRemoving, trigger: remove } = useDeleteSubstance(user)

  const isSubmitting = isAdding || isUpdating

  const [isRenaming, setIsRenaming] = useState<boolean>(false)

  const substanceNameField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => (s.trim().length > 0 ? null : "Must enter a substance name")
  })

  const isTouch = useMediaQuery("(pointer: coarse)")

  const canAddSubstance = (): boolean => allSubstances !== undefined && allSubstances.length < MAX_SUBSTANCES

  const hasAddedSubstance = async (substanceName: string): Promise<boolean> => {
    if (!isDefined(user)) {
      return false
    }

    const name = formatName(substanceName)

    const data = await add({
      ...defaultSubstance,
      name,
      streaks: [{ startDate: dayjs().format(DATETIME_FORMAT) }]
    } satisfies ISubstance)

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
        (s: ISubstance): boolean =>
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
    } satisfies ISubstance)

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

    if (env.DEBUG) {
      info(`Renamed ID ${id} to ${name}`)
    }

    handleClose()
  }

  const handleAdd = async (): Promise<void> => {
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

      if (!canAddSubstance()) {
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
  }

  const handleAddChangeKeyDown = async (e: KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      await handleAdd()
    }
  }

  const handleRemove = async (): Promise<void> => {
    if (isRemoving || !isDefined(user)) {
      return
    }

    // in case immediately removed
    hideNotification("update")
    hideNotification("setDate")

    const { id, name } = selectedSubstance

    if (id === undefined || id === 0) {
      return
    }

    const deletedId = await remove(id)

    if (deletedId === null) {
      const message = `Could not remove ${name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Remove Failed"
      })

      handleError(message)

      return
    }

    if (env.DEBUG) {
      info(`Deleted ID ${id}`)
    }

    const remainingSubstances = (allSubstances ?? []).filter((substance: ISubstance): boolean => substance.id !== id)

    setSelectedSubstance(remainingSubstances[0] ?? defaultSubstance)

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${name} removed.`,
      title: "Remove Substance"
    })

    closeRemove()
  }

  const handleChange = (name: string): void => {
    const substance = allSubstances?.find((s: ISubstance): boolean => s.name === name)
    if (substance === undefined) {
      return
    }

    setSelectedSubstance(substance)
  }

  const handleClose = (): void => {
    setIsRenaming(false)

    resetSubstance()

    closeAdd()
  }

  const resetSubstance = (): void => {
    substanceNameField.reset()
  }

  const handleOpen = (): void => {
    resetSubstance() // clear errors

    openAdd()

    substanceNameField.validate().catch(handleError)
  }

  const handleRename = (): void => {
    if (!(isHome && isDefined(selectedSubstance.name))) {
      return
    }

    setIsRenaming(true)

    substanceNameField.setValue(selectedSubstance.name)

    substanceNameField.setError(null)

    openAdd()
  }

  const buttonHandler = useLongPress(handleRename, { cancelOnMove: true })

  return (
    <>
      <Modal closeOnClickOutside={!isSubmitting} closeOnEscape={!isSubmitting} onClose={handleClose} opened={openedAdd}>
        <Stack gap="xl" p="md">
          <Text c="var(--text-primary)" fw="bold" size="xl">
            {isRenaming ? "Rename" : "Add"} Substance
          </Text>
          <Tooltip label="Substance Name">
            <TextInput
              {...substanceNameField.getInputProps()}
              data-autofocus={true}
              disabled={isSubmitting}
              maxLength={MAX_LEN_STR}
              onKeyDown={handleAddChangeKeyDown}
              placeholder="Enter substance name…"
              required={true}
              styles={inputStyles}
            />
          </Tooltip>
          <Group justify="flex-end" mt="sm">
            <Tooltip label="Cancel">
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
            <Tooltip label={isRenaming ? "Rename" : "Add"}>
              <Button
                bg="var(--gradient-add)"
                c="var(--text-dark)"
                disabled={isSubmitting || !isDefined(substanceNameField.getValue().trim())}
                leftSection={isRenaming ? <IconPencil size={20} /> : <IconPlus size={20} />}
                loading={isSubmitting}
                onClick={handleAdd}>
                {isRenaming ? "Rename" : "Add"}
              </Button>
            </Tooltip>
          </Group>
        </Stack>
      </Modal>
      <Modal closeOnClickOutside={!isRemoving} closeOnEscape={!isRemoving} onClose={closeRemove} opened={openedRemove}>
        <Stack>
          <Text c="var(--text-primary)" fw="bold" size="xl">
            Remove Substance
          </Text>
          <Text c="var(--accent-red)">
            Are you sure you want to remove{" "}
            <Text c="var(--accent-cyan)" fw="bold" span={true}>
              {selectedSubstance.name}
            </Text>
            ?
          </Text>
          <Group justify="flex-end" mt="sm">
            <Tooltip label="Cancel">
              <Button
                c="var(--text-primary)"
                data-autofocus={true}
                disabled={isRemoving}
                leftSection={<IconX size={20} />}
                onClick={closeRemove}
                style={{
                  borderColor: "var(--border-default)"
                }}
                variant="outline">
                Cancel
              </Button>
            </Tooltip>
            <Tooltip label="Remove">
              <Button
                bg="var(--gradient-remove)"
                c="var(--text-primary)"
                disabled={isRemoving}
                leftSection={<IconTrash size={20} />}
                loading={isRemoving}
                onClick={handleRemove}>
                Remove
              </Button>
            </Tooltip>
          </Group>
        </Stack>
      </Modal>
      <Paper h="100%">
        <Stack>
          <Group justify="space-between" wrap="nowrap">
            <Group wrap="nowrap">
              <ThemeIcon bg="var(--bg-active)" size={36}>
                <IconGlassFull size={24} />
              </ThemeIcon>
              <Text c="var(--text-primary)" fw="bold">
                SUBSTANCES
              </Text>
            </Group>
            {isHome === true && (
              <Group justify="flex-end">
                <Tooltip label="Add">
                  <Button
                    color="var(--accent-green)"
                    disabled={isSubmitting || isRemoving || !canAddSubstance()}
                    leftSection={<IconPlus size={20} />}
                    onClick={handleOpen}
                    size="xs"
                    variant="outline">
                    Add
                  </Button>
                </Tooltip>
                <Tooltip label="Remove">
                  <Button
                    color="var(--accent-red)"
                    disabled={!isDefined(allSubstances) || isRemoving || isSubmitting}
                    leftSection={<IconMinus size={20} />}
                    onClick={openRemove}
                    size="xs"
                    variant="outline">
                    Remove
                  </Button>
                </Tooltip>
              </Group>
            )}
          </Group>
          {substances.length > 0 && (
            <SegmentedControl
              data={substances}
              disabled={isSubmitting || isRemoving}
              fullWidth={true}
              onChange={handleChange}
              onDoubleClick={isHome ? handleRename : undefined}
              {...(isHome ? buttonHandler : {})}
              size="xl"
              style={segmentStyle}
              styles={segmentStyles}
              value={selectedSubstance.name}
              withItemsBorders={false}
            />
          )}
          {isHome === true && substances.length > 0 && (
            <Text c="var(--text-muted)" fs="italic" size="xxs" ta="center">
              {isTouch ? "Hold" : "Double-click"} to rename
            </Text>
          )}
        </Stack>
      </Paper>
    </>
  )
}
