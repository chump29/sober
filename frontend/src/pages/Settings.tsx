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

import { default as useSWR } from "swr/immutable"
import { match, P } from "ts-pattern"

import { Substances } from "../components/Substances.tsx"
import { env } from "../env.ts"
import { useUpdateSubstance, useUpdateUser } from "../hooks/mutate.ts"
import { Endpoint, getKeyByValue, handleError, validate } from "../utils/index.ts"
import { type ISelectOption } from "../utils/interfaces/ISelectOption.ts"
import { type ISubstance } from "../utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../utils/interfaces/ISubstancesProps.ts"
import {
  AvatarType,
  AvatarTypeSchema,
  CostType,
  CostTypeSchema,
  type IUpdateUser,
  type IUser,
  StatsType,
  StatsTypeSchema
} from "../utils/schemas.ts"

const toOptions = <T extends Record<string, number>>(obj: T): readonly ISelectOption[] =>
  Object.entries(obj)
    .sort(([, a], [, b]): number => a - b)
    .map(
      ([label, value]): ISelectOption => ({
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

export const Settings = ({
  allSubstances,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: ISubstancesProps): JSX.Element => {
  const { isMutating: isUpdatingSubstance, trigger: updateSubstance } = useUpdateSubstance(user)
  const { isMutating: isUpdatingUser, trigger: updateUser } = useUpdateUser(user)

  const { data: currentUser } = useSWR<Nullable<IUser>>(user ? [Endpoint.User, user] : null)

  const isUpdating = isUpdatingSubstance || isUpdatingUser

  const [prevSubstanceId, setPrevSubstanceId] = useState<Optional<number>>(selectedSubstance.id)
  const [prevCost, setPrevCost] = useState<number>(selectedSubstance.cost)
  const [costInput, setCostInput] = useState<number>(selectedSubstance.cost)

  if (prevSubstanceId !== selectedSubstance.id || prevCost !== selectedSubstance.cost) {
    setPrevSubstanceId(selectedSubstance.id)
    setPrevCost(selectedSubstance.cost)
    setCostInput(selectedSubstance.cost)
  }

  const handleUpdateSubstance = async (updates: Partial<ISubstance>, label: string): Promise<void> => {
    const { id } = selectedSubstance

    if (!(user && id) || isUpdating) {
      return
    }

    const data = await updateSubstance({
      ...selectedSubstance,
      ...updates
    } satisfies ISubstance)

    if (!data) {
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
  }

  const handleUpdateUser = async (userData: IUpdateUser): Promise<void> => {
    if (!user || isUpdating) {
      return
    }

    const data = await updateUser(userData)

    const label = userData.avatarType === undefined ? Label.Seed : Label.AvatarType

    if (!data) {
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

    const message = match<IUpdateUser, string>(userData)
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
  }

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
                <Grid.Col span={{ base: 12, md: 6 }}>
                  <Stack gap="md">
                    <Text c="var(--text-muted)" fw={700} size="xs" tt="uppercase">
                      {selectedSubstance.name} Preferences
                    </Text>
                    <Tooltip label={Label.StatsType}>
                      <Select
                        allowDeselect={false}
                        data={statsTypeOptions}
                        disabled={isUpdating}
                        label={Label.StatsType}
                        onChange={async (value: Nullable<string>): Promise<void> => {
                          const statsType = validate(value === null ? null : Number(value), StatsTypeSchema)

                          if (statsType !== null) {
                            await handleUpdateSubstance({ statsType }, Label.StatsType)
                          }
                        }}
                        value={String(selectedSubstance.statsType)}
                        withAlignedLabels={true}
                        withScrollArea={false}
                      />
                    </Tooltip>
                    {selectedSubstance.statsType === StatsType.Alcohol && (
                      <Tooltip label={Label.ShowCoin} refProp="rootRef">
                        <Switch
                          checked={selectedSubstance.showCoin}
                          description="Display AA Coin"
                          disabled={isUpdating}
                          label={Label.ShowCoin}
                          onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                            await handleUpdateSubstance({ showCoin: e.currentTarget.checked }, Label.ShowCoin)
                          }
                        />
                      </Tooltip>
                    )}
                    <Tooltip label={Label.ShowDecimals} refProp="rootRef">
                      <Switch
                        checked={selectedSubstance.showDecimals}
                        description="Show decimal places"
                        disabled={isUpdating}
                        label={Label.ShowDecimals}
                        onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                          await handleUpdateSubstance({ showDecimals: e.currentTarget.checked }, Label.ShowDecimals)
                        }
                      />
                    </Tooltip>
                    <Tooltip label={Label.ShowCost} refProp="rootRef">
                      <Switch
                        checked={selectedSubstance.showCost}
                        description="Display cost savings"
                        disabled={isUpdating}
                        label={Label.ShowCost}
                        onChange={async (e: ChangeEvent<HTMLInputElement>): Promise<void> =>
                          await handleUpdateSubstance({ showCost: e.currentTarget.checked }, Label.ShowCost)
                        }
                      />
                    </Tooltip>
                    {selectedSubstance.showCost === true && (
                      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
                        <Tooltip label={`Cost Per ${getKeyByValue(CostType, selectedSubstance.costType)}`}>
                          <NumberInput
                            allowNegative={false}
                            data-autofocus={true}
                            decimalScale={2}
                            disabled={isUpdating}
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
                        <Tooltip label={Label.CostFrequency}>
                          <Select
                            allowDeselect={false}
                            data={costTypeOptions}
                            disabled={isUpdating}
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
                <Grid.Col hiddenFrom="md" span={12}>
                  <Divider styles={horizontalDividerStyles} />
                </Grid.Col>
              </>
            )}
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Group align="stretch" gap="xl" h="100%" wrap="nowrap">
                {hasSubstances && <Divider orientation="vertical" styles={verticalDividerStyles} visibleFrom="md" />}
                <Stack gap="md" justify="space-between" w="100%">
                  <Stack gap="md">
                    <Text c="var(--text-muted)" fw={700} size="xs" tt="uppercase">
                      Account Profile
                    </Text>
                    <Tooltip label={Label.AvatarType}>
                      <Select
                        allowDeselect={false}
                        data={avatarTypeOptions}
                        disabled={isUpdating}
                        label={Label.AvatarType}
                        onChange={async (value: Nullable<string>): Promise<void> => {
                          const avatarType = validate(value === null ? null : Number(value), AvatarTypeSchema)

                          if (avatarType !== null) {
                            await handleUpdateUser({ avatarType })
                          }
                        }}
                        value={String(currentUser?.avatarType ?? AvatarType.Landscape)}
                        withAlignedLabels={true}
                        withScrollArea={false}
                      />
                    </Tooltip>
                    <Tooltip label={Label.Seed}>
                      <TextInput
                        description="Clear to use default seed"
                        disabled={true}
                        label={Label.Seed}
                        styles={textStyles}
                        value={currentUser?.avatarSeed ?? ""}
                      />
                    </Tooltip>
                  </Stack>
                  <Group grow={true}>
                    <Tooltip label={Label.Randomize}>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        disabled={isUpdating}
                        leftSection={
                          <ThemeIcon bg="var(--bg-aa)" size={24}>
                            <IconArrowsShuffle2 size={12} />
                          </ThemeIcon>
                        }
                        onClick={async (): Promise<void> =>
                          await handleUpdateUser({ avatarSeed: crypto.randomUUID().replaceAll("-", "") })
                        }
                        size="xs">
                        {Label.Randomize}
                      </Button>
                    </Tooltip>
                    <Tooltip label={Label.Clear}>
                      <Button
                        bg="var(--gradient-primary)"
                        c="var(--text-dark)"
                        disabled={isUpdating || !currentUser?.avatarSeed}
                        leftSection={
                          <ThemeIcon bg="var(--bg-aa)" size={24}>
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
