// Draws the progress strip. Takes a view as data and reads no files.
import type { Elements } from 'claude-code'

import { selectEpic, selectStory } from './browse'
import type { Browse } from './details-pane'
import { currentStory, PHASES, storyPhase } from './progress'
import type { Epic, EpicProgress, EpicsView, Story } from './types'

// Below this many columns the parts stack and only the current phase is named.
// The labelled stepper is 62 cells wide.
const WIDE_COLUMNS = 72

type StripElements = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button' | 'Select'>

export function drawStrip(
  elements: StripElements,
  view: EpicsView,
  columns: number,
  isPaneOpen: boolean,
  browse: Browse,
  togglePane: () => Promise<void>,
) {
  const { Box, Text, Button, Select } = elements
  const { epics, active, epic, story } = view
  const { progress } = epic
  const isWide = columns >= WIDE_COLUMNS

  return (
    <Box flexDirection="column">
      <Box columnGap={2} justifyContent="space-between">
        <Box
          flexDirection={isWide ? 'row' : 'column'}
          columnGap={2}
          flexShrink={1}
          minWidth={0}
        >
          <Box flexShrink={1} minWidth={0}>
            <Select
              key="epic"
              label="Epic"
              value={epic.dir}
              options={epics.map(option => ({
                value: option.dir,
                label: epicLabel(option, option.dir === active?.dir),
              }))}
              onSelect={dir => browse(selectEpic(view, dir))}
            />
          </Box>
          {progress.kind === 'ok' && story && (
            <Box flexShrink={1} minWidth={0}>
              <Select
                key="story"
                label="Story"
                value={String(story.number)}
                options={progress.value.stories.map(option => ({
                  value: String(option.number),
                  label: storyLabel(
                    option,
                    progress.value,
                    epic.dir === active?.dir && option.number === currentStory(epic)?.number,
                  ),
                }))}
                onSelect={number => browse(selectStory(view, Number(number)))}
              />
            </Box>
          )}
        </Box>
        <Box flexShrink={0}>
          <Button
            key="details"
            label={isPaneOpen ? 'Hide details' : 'Details'}
            onPress={togglePane}
          />
        </Box>
      </Box>
      {progress.kind === 'ok' ? (
        drawPhases(elements, storyPhase(progress.value, story), isWide)
      ) : (
        <Text dimColor>{progress.message}</Text>
      )}
    </Box>
  )
}

const label = (number: number, title: string, isActive: boolean) =>
  `${isActive ? '● ' : ''}${number}${title && `: ${title}`}`

const epicLabel = ({ number, progress }: Epic, isActive: boolean) =>
  label(number, progress.kind === 'ok' ? progress.value.title : '', isActive)

function storyLabel(story: Story, { phase }: EpicProgress, isActive: boolean) {
  const status = (story.status === 'in-progress' && phase) || story.status
  return label(story.number, story.title, isActive) + (status && ` (${status})`)
}

function drawPhases(
  { Box, Text }: StripElements,
  { phase, phaseIndex }: Pick<EpicProgress, 'phase' | 'phaseIndex'>,
  isWide: boolean,
) {
  return (
    <Box flexWrap="wrap" columnGap={isWide ? 2 : 1}>
      {PHASES.map(({ label }, index) => {
        if (index === phaseIndex) {
          return (
            <Text color="claude" weight="bold">
              {`● ${label}`}
            </Text>
          )
        }
        const mark = index < phaseIndex ? '✓' : '○'
        return <Text dimColor>{isWide ? `${mark} ${label}` : mark}</Text>
      })}
      {phaseIndex === -1 && phase !== '' && (
        <Text color="claude" weight="bold">
          {phase}
        </Text>
      )}
    </Box>
  )
}
