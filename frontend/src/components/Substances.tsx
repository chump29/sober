import { type CSSProperties, type JSX, useState } from "react"

import { IconCategory2, IconMinus, IconPlus } from "@tabler/icons-react"

import {
  Button,
  Group,
  Paper,
  SegmentedControl,
  type SegmentedControlProps,
  Stack,
  Text,
  ThemeIcon,
  Tooltip
} from "@mantine/core"
import { useDisclosure, useLongPress, useMediaQuery } from "@mantine/hooks"

import { MAX_SUBSTANCES, Pattern, vibrate } from "../constants/ui.ts"
import { type SharedProps } from "../types/shared.ts"
import { isDefined } from "../utils/helpers.ts"
import { type Substance } from "../utils/schemas.ts"
import { RemoveSubstanceModal } from "./RemoveSubstanceModal.tsx"
import { SubstanceFormModal } from "./SubstanceFormModal.tsx"

import "./Substances.css"
import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"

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

const Substances = ({
  allSubstances,
  isHome = false,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: SharedProps): JSX.Element => {
  const [openedForm, { open: openForm, close: closeForm }] = useDisclosure(false)
  const [openedRemove, { open: openRemove, close: closeRemove }] = useDisclosure(false)

  const [isRenaming, setIsRenaming] = useState<boolean>(false)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  const [isRemoving, setIsRemoving] = useState<boolean>(false)

  const isTouch = useMediaQuery("(pointer: coarse)")

  const { isOnline, requireOnline } = useOnlineStatus()

  const canAdd = isOnline && allSubstances !== undefined && allSubstances.length < MAX_SUBSTANCES

  const isBusy = isSubmitting || isRemoving || !isOnline

  const handleChange = (name: string): void => {
    const substance = allSubstances?.find((s: Substance): boolean => s.name === name)
    if (substance === undefined) {
      return
    }

    setSelectedSubstance(substance)
  }

  const handleCloseForm = (): void => {
    setIsRenaming(false)

    closeForm()
  }

  const handleOpenAdd = requireOnline((): void => {
    setIsRenaming(false)

    openForm()
  })

  const handleOpenRename = requireOnline((): void => {
    if (!(isHome && isDefined(selectedSubstance.name))) {
      return
    }

    setIsRenaming(true)

    openForm()
  })

  const handleLongPressRename = (): void => {
    if (!(isHome && isDefined(selectedSubstance.name))) {
      return
    }

    vibrate(Pattern.Short)

    handleOpenRename()
  }

  const buttonHandler = useLongPress(handleLongPressRename, { cancelOnMove: true })

  return (
    <>
      <SubstanceFormModal
        allSubstances={allSubstances}
        canAdd={canAdd}
        isOpened={openedForm}
        isRenaming={isRenaming}
        onClose={handleCloseForm}
        onSubmittingChange={setIsSubmitting}
        selectedSubstance={selectedSubstance}
        setSelectedSubstance={setSelectedSubstance}
        user={user}
      />
      <RemoveSubstanceModal
        allSubstances={allSubstances}
        isOpened={openedRemove}
        onClose={closeRemove}
        onRemovingChange={setIsRemoving}
        selectedSubstance={selectedSubstance}
        setSelectedSubstance={setSelectedSubstance}
        user={user}
      />
      <Paper h="100%">
        <Stack>
          <Group justify="space-between" wrap="nowrap">
            <Group wrap="nowrap">
              <ThemeIcon bg="var(--bg-active)" size={36}>
                <IconCategory2 size={24} />
              </ThemeIcon>
              <Text c="var(--text-primary)" fw="bold">
                SUBSTANCES
              </Text>
            </Group>
            {isHome === true && (
              <Group justify="flex-end">
                <Tooltip disabled={isBusy || !canAdd} label="Add">
                  <Button
                    color="var(--accent-green)"
                    disabled={isBusy || !canAdd}
                    leftSection={<IconPlus size={20} />}
                    onClick={handleOpenAdd}
                    size="xs"
                    variant="outline">
                    Add
                  </Button>
                </Tooltip>
                <Tooltip disabled={!isDefined(allSubstances) || isBusy} label="Remove">
                  <Button
                    color="var(--accent-red)"
                    disabled={!isDefined(allSubstances) || isBusy}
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
              key={selectedSubstance.name}
              onChange={handleChange}
              onDoubleClick={isHome ? handleOpenRename : undefined}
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

export { Substances }
