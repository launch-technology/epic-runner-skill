// Draws one document, with a Back button.
import { closeDocument } from './browse'
import type { Browse, PaneElements } from './details-pane'
import type { EpicsView } from './types'

export function drawDocument(
  { Box, Text, Button, Markdown }: PaneElements,
  { epic, story }: EpicsView,
  { label, content }: NonNullable<EpicsView['open']>,
  browse: Browse,
) {
  return (
    <Box flexDirection="column" rowGap={1}>
      <Box columnGap={2}>
        <Button key="back" label="Back" onPress={() => browse(closeDocument)} />
        <Text weight="semibold">{`Epic ${epic.number}, story ${story?.number}: ${label}`}</Text>
      </Box>
      {/* In the terminal, Back stays put while the document scrolls. */}
      <Box flexDirection="column" overflowY="scroll">
        {content.kind === 'ok' ? (
          <Markdown text={content.value} />
        ) : (
          <Text dimColor>{content.message}</Text>
        )}
      </Box>
    </Box>
  )
}
