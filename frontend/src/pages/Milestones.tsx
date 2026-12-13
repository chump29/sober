import { type JSX } from "react"

import {
  IconChartLine,
  IconCircleCheckFilled,
  IconDots,
  IconInfoCircleFilled,
  IconLock,
  IconLockOpen2
} from "@tabler/icons-react"

import { Box, Group, Paper, Progress, SimpleGrid, Stack, Text, ThemeIcon, Title } from "@mantine/core"

import { default as dayjs } from "dayjs"

import { Substances } from "../components/Substances.tsx"
import { getMilestones } from "../utils/calc.ts"
import { useMinutes } from "../utils/displayStore.ts"
import { FACTOR } from "../utils/index.ts"
import { type IMilestone } from "../utils/interfaces/IMilestone.ts"
import { getStartDate } from "../utils/interfaces/ISubstance.ts"
import { type ISubstancesProps } from "../utils/interfaces/ISubstancesProps.ts"
import { DATETIME_FORMAT_MILESTONE, DATETIME_FORMAT_SHORT } from "../utils/schemas.ts"

const MilestoneItem = ({ completed, label, targetDate }: IMilestone): JSX.Element => {
  const Icon = completed ? IconLockOpen2 : IconLock

  return (
    <Paper
      bd={`1px solid ${completed ? "var(--text-savings)" : "var(--border-default)"}`}
      bg={completed ? "var(--bg-savings)" : "var(--bg-secondary)"}
      h="100%">
      <Group align="flex-start" gap="md" wrap="nowrap">
        <ThemeIcon bg={completed ? "var(--bg-savings)" : "var(--bg-active)"} size={36}>
          <Icon size={24} />
        </ThemeIcon>
        <Stack gap="xs" miw={0}>
          <Title>{label}</Title>
          <Group align="center" gap={6} wrap="nowrap">
            {completed ? (
              <>
                <IconCircleCheckFilled color="var(--text-savings)" size={20} />
                <Text c="var(--text-savings)" fw={600} size="sm">
                  Completed
                </Text>
              </>
            ) : (
              <>
                <IconDots color="var(--text-muted)" size={20} />
                <Text c="var(--text-muted)" fw={600} size="sm">
                  Upcoming
                </Text>
              </>
            )}
          </Group>
          <Text c="var(--text-secondary)" size="sm">
            {completed ? "Reached" : "Target"}: {targetDate.format(DATETIME_FORMAT_MILESTONE)}
          </Text>
        </Stack>
      </Group>
    </Paper>
  )
}

export const Milestones = ({
  allSubstances,
  selectedSubstance,
  setSelectedSubstance,
  substances,
  user
}: ISubstancesProps): JSX.Element => {
  useMinutes() // trigger render every minute

  const now = dayjs()

  const startDate = getStartDate(selectedSubstance)

  const milestones = getMilestones(startDate, now)

  const completed = milestones.filter((milestone: IMilestone): boolean => milestone.completed).length

  const percentage = Math.trunc((completed / milestones.length) * FACTOR)

  return (
    <Stack>
      <Substances
        allSubstances={allSubstances}
        selectedSubstance={selectedSubstance}
        setSelectedSubstance={setSelectedSubstance}
        substances={substances}
        user={user}
      />
      <Paper>
        <Stack gap="xl">
          <Group align="flex-start" gap="sm" wrap="nowrap">
            <ThemeIcon bg="var(--bg-hours)" size={36}>
              <IconChartLine size={24} />
            </ThemeIcon>
            <Stack miw={0}>
              <Title c="var(--text-secondary)">YOUR JOURNEY</Title>
              <Text c="var(--text-muted)" size="xs">
                Every milestone is worth celebrating
              </Text>
            </Stack>
          </Group>
          <Group align="center" justify="space-between">
            <Stack gap="xl">
              <Box>
                <Group gap={8} pl={{ base: "md", md: "xl" }} wrap="nowrap">
                  <IconInfoCircleFilled color="var(--text-secondary)" size={16} />
                  <Text c="var(--text-muted)" size="xxs">
                    Started on {dayjs(startDate).format(DATETIME_FORMAT_SHORT)}
                  </Text>
                </Group>
              </Box>
              <Title>
                <Text c="var(--accent-pink)" component="span" inherit={true}>
                  {completed}
                </Text>{" "}
                of{" "}
                <Text c="var(--accent-pink)" component="span" inherit={true}>
                  {milestones.length}
                </Text>{" "}
                Milestones Reached
              </Title>
            </Stack>
          </Group>
          <Progress.Root radius="xl" size="lg">
            <Progress.Section bg="var(--gradient-primary)" c="var(--text-dark)" fw="bold" fz="xs" value={percentage}>
              {percentage >= 10 ? `${percentage}%` : null}
            </Progress.Section>
          </Progress.Root>
        </Stack>
      </Paper>
      <SimpleGrid cols={{ base: 1, lg: 3, sm: 2 }} spacing="md">
        {milestones.map(
          (milestone: IMilestone): JSX.Element => (
            <MilestoneItem key={milestone.label} {...milestone} />
          )
        )}
      </SimpleGrid>
    </Stack>
  )
}
