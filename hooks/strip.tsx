// Draws the progress strip. Takes progress as data and reads no files.
import type { Elements } from 'claude-code'

import { PHASES } from './progress'
import type { EpicProgress } from './progress'

// Below this many columns the parts stack and only the current phase is named.
// The labelled stepper is 62 cells wide.
const WIDE_COLUMNS = 72

const heading = (kind: string, number: number, title: string) =>
  title ? `${kind} ${number}: ${title}` : `${kind} ${number}`

export function drawStrip(
  { Box, Text }: Pick<Elements['terminal'], 'Box' | 'Text'>,
  { number, title, story, phase, phaseIndex }: EpicProgress,
  columns: number,
) {
  const isWide = columns >= WIDE_COLUMNS

  return (
    <Box flexDirection="column">
      <Box flexDirection={isWide ? 'row' : 'column'} columnGap={2}>
        <Box flexShrink={1} minWidth={0}>
          <Text weight="semibold" wrap="truncate-end">
            {heading('Epic', number, title)}
          </Text>
        </Box>
        {story && (
          <Box flexShrink={1} minWidth={0}>
            <Text wrap="truncate-end">
              {heading('Story', story.number, story.title)}
            </Text>
          </Box>
        )}
      </Box>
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
    </Box>
  )
}
