import { type ChangeEvent, type JSX, useState } from "react"

import {
  IconArrowsShuffle2,
  IconCheck,
  IconCircleLetterX,
  IconExclamationCircle,
  IconSettings
} from "@tabler/icons-react"

import {
  Button,
  Divider,
  type DividerProps,
  Grid,
  Group,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  ThemeIcon,
  Title,
  Tooltip
} from "@mantine/core"
import { showNotification } from "@mantine/notifications"

import { info } from "@postfmly/logger"
import { type Nullable, type Optional } from "@postfmly/types"

import { useAutoAnimate } from "@formkit/auto-animate/react"
import { default as useSWR } from "swr/immutable"
import { match, P } from "ts-pattern"

import { Substances } from "../components/Substances.tsx"
import { Endpoint } from "../constants/endpoints.ts"
import { StatsType } from "../constants/metrics.ts"
import { EMPTY } from "../constants/shared.ts"
import { CostType } from "../constants/substances.ts"
import { AvatarType } from "../constants/ui.ts"
import { env } from "../env.ts"
import { useUpdateSubstance, useUpdateUser } from "../hooks/mutate.ts"
import { useOnlineStatus } from "../hooks/useOnlineStatus.tsx"
import { type SharedProps } from "../types/shared.ts"
import { type SelectOption } from "../types/ui.ts"
import { handleError } from "../utils/errors.ts"
import { getKeyByValue, getRandomSeed, isDefined } from "../utils/helpers.ts"
import {
  AvatarTypeSchema,
  CostTypeSchema,
  StatsTypeSchema,
  type Substance,
  type UpdateUser,
  type User,
  validate
} from "../utils/schemas.ts"

const toOptions = <T extends Record<string, number>>(obj: T): Readonly<SelectOption[]> =>
  Object.entries(obj)
    .sort(([, a], [, b]): number => a - b)
    .map(
      ([label, value]): SelectOption => ({
        label,
        value: String(value)
      })
    )

const costTypeOptions = toOptions(CostType)
const statsTypeOptions = toOptions(StatsType)
const avatarTypeOptions = toOptions(AvatarType)

const Label = {
  AvatarType: "Avatar Type",
  Clear: "Clear",
  Cost: "Cost",
  CostFrequency: "Cost Frequency",
  Randomize: "Randomize",
  Seed: "Avatar Seed",
  ShowCoin: "Show Coin",
  ShowCost: "Show Cost",
  ShowDecimals: "Show Decimals",
  StatsType: "Stats Type"
} as const

const verticalDividerStyles: DividerProps["styles"] = {
  root: {
    background: "linear-gradient(180deg, transparent, var(--border-default), transparent)",
    border: 0,
    width: 1
  }
}

const horizontalDividerStyles: DividerProps["styles"] = {
  root: {
    background: "linear-gradient(90deg, transparent, var(--border-default), transparent)",
    border: 0,
    height: 1
  }
}

const textStyles: TextInputProps["styles"] = {
  input: {
    backgroundColor: "var(--bg-disabled)",
    borderStyle: "dashed",
    color: "var(--accent-pink)",
    cursor: "help",
    fontFamily: "monospace",
    fontSize: "0.75rem",
    fontWeight: 600,
    opacity: 1,
    textAlign: "center",
    WebkitTextFillColor: "var(--accent-pink)"
  }
}

const SPAN_MIN = 6
const SPAN_MAX = 12

const Settings = ({
  allSubstances,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: SharedProps): JSX.Element => {
  const [preferencesParent] = useAutoAnimate()

  const { isMutating: isUpdatingSubstance, trigger: updateSubstance } = useUpdateSubstance(user)
  const { isMutating: isUpdatingUser, trigger: updateUser } = useUpdateUser(user)

  const { data: currentUser } = useSWR<Nullable<User>>(isDefined(user) ? [Endpoint.User, user] : null)

  const isUpdating = isUpdatingSubstance || isUpdatingUser

  const [prevSubstanceId, setPrevSubstanceId] = useState<Optional<number>>(selectedSubstance.id)
  const [prevCost, setPrevCost] = useState<number>(selectedSubstance.cost)
  const [costInput, setCostInput] = useState<number>(selectedSubstance.cost)

  const { isOnline, requireOnline } = useOnlineStatus()

  const isDisabled = isUpdating || !isOnline

  if (prevSubstanceId !== selectedSubstance.id || prevCost !== selectedSubstance.cost) {
    setPrevSubstanceId(selectedSubstance.id)
    setPrevCost(selectedSubstance.cost)
    setCostInput(selectedSubstance.cost)
  }

  const handleUpdateSubstance = requireOnline(async (updates: Partial<Substance>, label: string): Promise<void> => {
    const { id } = selectedSubstance

    if (!isDefined(user) || id === undefined || isUpdating) {
      return
    }

    const data = await updateSubstance({
      ...selectedSubstance,
      ...updates
    } satisfies Substance)

    if (data === null) {
      const message = `Could not update ${label} for ${selectedSubstance.name}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Setting Update Failed"
      })

      handleError(message)

      return
    }

    setSelectedSubstance(data)

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message: `${label} updated for ${data.name}.`,
      title: "Setting Updated"
    })

    if (env.DEBUG) {
      info(`${data.name} updated`)
    }
  })

  const handleUpdateUser = requireOnline(async (userData: UpdateUser): Promise<void> => {
    if (!isDefined(user) || isUpdating) {
      return
    }

    const data = await updateUser(userData)

    const label = userData.avatarType === undefined ? Label.Seed : Label.AvatarType

    if (data === null) {
      const message = `Could not update ${label}`

      showNotification({
        color: "var(--accent-red)",
        icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
        message,
        title: "Setting Update Failed"
      })

      handleError(message)

      return
    }

    const message = match<UpdateUser, string>(userData)
      .with({ avatarType: P.nonNullable }, () => `${Label.AvatarType} updated.`)
      .with({ avatarSeed: P.string.minLength(1) }, () => `${Label.Seed} randomized.`)
      .otherwise(() => `${Label.Seed} cleared.`)

    showNotification({
      color: "var(--accent-green)",
      icon: <IconCheck color="var(--text-primary)" size={20} />,
      id: "update",
      message,
      title: "Setting Updated"
    })

    if (env.DEBUG) {
      info(`${data.name} updated ${label}`)
    }
  })

  const hasSubstances = substances.length > 0

  return (
    <Stack>
      <Substances
        allSubstances={allSubstances}
        selectedSubstance={selectedSubstance}
        setSelectedSubstance={setSelectedSubstance}
        substances={substances}
        user={user}
      />
      <Paper w="100%">
        <Stack gap="xl">
          <Group align="flex-start" gap="sm" wrap="nowrap">
            <ThemeIcon bg="var(--bg-active)" size={36}>
              <IconSettings size={24} />
            </ThemeIcon>
            <Stack gap={2} miw={0}>
              <Title c="var(--text-secondary)">SETTINGS</Title>
              <Text c="var(--text-muted)" size="xs">
                Customize these settings to your preference
              </Text>
            </Stack>
          </Group>
          <Grid align="stretch" gap="xl">
            {hasSubstances && (
              <>
                <Grid.Col span={{ base: SPAN_MAX, md: SPAN_MIN }}>
                  <Stack gap="md" ref={preferencesParent}>
                    <Text c="var(--text-muted)" fw={700} size="xs" tt="uppercase">
                      {selectedSubstance.name} Preferences
                    </Text>
                    <Tooltip disabled={isDisabled} label={Label.StatsType}>
                      <Select
                        allowDeselect={false}
                        data={statsTypeOptions}
                        disabled={isDisabled}
                        label={Label.StatsType}
                        onChange={async (value: Nullable<string>): Promise<void> => {
                          const statsType = validate(value === null ? null : Number(value), StatsTypeSchema)

                          if (statsType !== null) {
                            // ? where to put requireOnline
                            await handleUpdateSubstance({ statsType }, Label.StatsType)
                          }
                        }}
                        value={String(selectedSubstance.statsType)}
                        withAlignedLabels={true}
                        withScrollArea={false}
                      />
                    </Tooltip>
                    <Tooltip disabled={isDisabled} label={Label.ShowCoin} refProp="rootRef">
                      <Switch
                        checked={selectedSubstance.showCoin}
                        description="Display Milestone Coin"
                        disabled={isDisabled}
                        label={Label.ShowCoin}
                        onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                          await handleUpdateSubstance({ showCoin: e.currentTarget.checked }, Label.ShowCoin)
                        }
                      />
                    </Tooltip>
                    <Tooltip disabled={isDisabled} label={Label.ShowDecimals} refProp="rootRef">
                      <Switch
                        checked={selectedSubstance.showDecimals}
                        description="Show decimal places"
                        disabled={isDisabled}
                        label={Label.ShowDecimals}
                        onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                          await handleUpdateSubstance({ showDecimals: e.currentTarget.checked }, Label.ShowDecimals)
                        }
                      />
                    </Tooltip>
                    <Tooltip disabled={isDisabled} label={Label.ShowCost} refProp="rootRef">
                      <Switch
                        checked={selectedSubstance.showCost}
                        description="Display cost savings"
                        disabled={isDisabled}
                        label={Label.ShowCost}
                        onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                          await handleUpdateSubstance({ showCost: e.currentTarget.checked }, Label.ShowCost)
                        }
                      />
                    </Tooltip>
                    {selectedSubstance.showCost === true && (
                      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
                        <Tooltip
                          disabled={isDisabled}
                          label={`Cost Per ${getKeyByValue(CostType, selectedSubstance.costType)}`}>
                          <NumberInput
                            allowNegative={false}
                            data-autofocus={true}
                            decimalScale={2}
                            disabled={isDisabled}
                            error={costInput <= 0 ? "Cost must be greater than zero" : undefined}
                            fixedDecimalScale={true}
                            hideControls={true}
                            label={`Cost Per ${getKeyByValue(CostType, selectedSubstance.costType)}`}
                            min={0}
                            onBlur={async (): Promise<void> => {
                              if (costInput <= 0 || costInput === selectedSubstance.cost) {
                                return
                              }

                              await handleUpdateSubstance({ cost: costInput }, Label.Cost)
                            }}
                            onChange={(value: string | number): void => {
                              const cost = match<string | number, number>(value)
                                .with(P.number, (num: number) => num)
                                .with("", () => 0)
                                .with(P.string, (str: string) => Number(str))
                                .exhaustive()

                              setCostInput(Number.isNaN(cost) ? 0 : cost)
                            }}
                            placeholder="Enter cost…"
                            prefix="$ "
                            value={costInput}
                            withAsterisk={true}
                          />
                        </Tooltip>
                        <Tooltip disabled={isDisabled} label={Label.CostFrequency}>
                          <Select
                            allowDeselect={false}
                            data={costTypeOptions}
                            disabled={isDisabled}
                            label={Label.CostFrequency}
                            onChange={async (value: Nullable<string>): Promise<void> => {
                              const costType = validate(value === null ? null : Number(value), CostTypeSchema)

                              if (costType !== null) {
                                await handleUpdateSubstance({ costType }, Label.CostFrequency)
                              }
                            }}
                            value={String(selectedSubstance.costType)}
                            withAlignedLabels={true}
                            withScrollArea={false}
                          />
                        </Tooltip>
                      </SimpleGrid>
                    )}
                  </Stack>
                </Grid.Col>
                <Grid.Col hiddenFrom="md" span={SPAN_MAX}>
                  <Divider styles={horizontalDividerStyles} />
                </Grid.Col>
              </>
            )}
            <Grid.Col span={{ base: SPAN_MAX, md: hasSubstances ? SPAN_MIN : SPAN_MAX }}>
              <Group align="stretch" gap="xl" h="100%" wrap="nowrap">
                {hasSubstances && <Divider orientation="vertical" styles={verticalDividerStyles} visibleFrom="md" />}
                <Stack gap="md" w="100%">
                  <Text c="var(--text-muted)" fw={700} size="xs" tt="uppercase">
                    Account Profile
                  </Text>
                  <Tooltip disabled={isDisabled} label={Label.AvatarType}>
                    <Select
                      allowDeselect={false}
                      data={avatarTypeOptions}
                      disabled={isDisabled}
                      label={Label.AvatarType}
                      onChange={async (value: Nullable<string>): Promise<void> => {
                        const avatarType = validate(value === null ? null : Number(value), AvatarTypeSchema)

                        if (avatarType !== null) {
                          await handleUpdateUser({ avatarType })
                        }
                      }}
                      value={String(currentUser?.avatarType ?? AvatarType.Glass)}
                      withAlignedLabels={true}
                      withScrollArea={false}
                    />
                  </Tooltip>
                  <Tooltip disabled={true} label={Label.Seed}>
                    <TextInput
                      description="Clear to use default seed"
                      disabled={true}
                      label={Label.Seed}
                      styles={textStyles}
                      value={currentUser?.avatarSeed ?? EMPTY}
                    />
                  </Tooltip>
                  <Group grow={true}>
                    <Tooltip disabled={isDisabled} label={Label.Randomize}>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        disabled={isDisabled}
                        leftSection={
                          <ThemeIcon bg="var(--bg-coin)" size={24}>
                            <IconArrowsShuffle2 size={12} />
                          </ThemeIcon>
                        }
                        onClick={async (): Promise<void> => await handleUpdateUser({ avatarSeed: getRandomSeed() })}
                        size="xs">
                        {Label.Randomize}
                      </Button>
                    </Tooltip>
                    <Tooltip disabled={isDisabled || !isDefined(currentUser?.avatarSeed)} label={Label.Clear}>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        disabled={isDisabled || !isDefined(currentUser?.avatarSeed)}
                        leftSection={
                          <ThemeIcon bg="var(--bg-coin)" size={24}>
                            <IconCircleLetterX size={12} />
                          </ThemeIcon>
                        }
                        onClick={async (): Promise<void> => await handleUpdateUser({ avatarSeed: null })}
                        size="xs">
                        {Label.Clear}
                      </Button>
                    </Tooltip>
                  </Group>
                </Stack>
              </Group>
            </Grid.Col>
          </Grid>
        </Stack>
      </Paper>
    </Stack>
  )
}

export { Settings }
