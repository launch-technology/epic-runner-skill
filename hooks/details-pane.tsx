// Draws the Details pane: the selected story's description and documents.
import type { Elements } from 'claude-code'

import { openDocument } from './browse'
import type { BrowsingChange } from './browse'
import { drawDocument } from './document-view'
import type { EpicsView } from './types'

export type PaneElements = Pick<Elements['terminal'], 'Box' | 'Text' | 'Button' | 'Markdown'>

export type Browse = (change: BrowsingChange) => Promise<void>

export function drawDetailsPane(
  elements: PaneElements,
  view: EpicsView | null,
  browse: Browse,
) {
  const { Box, Text, Button, Markdown } = elements
  if (view === null) return <Text dimColor>No epics in .epics yet.</Text>
  if (view.open) return drawDocument(elements, view, view.open, browse)

  const { epic, story, overview, documents } = view
  if (epic.progress.kind !== 'ok') return <Text dimColor>{epic.progress.message}</Text>
  if (story === null) return <Text dimColor>No stories listed yet.</Text>

  const description =
    overview.kind === 'ok' ? overview.value.get(story.number)?.description : null
  return (
    <Box flexDirection="column" rowGap={1}>
      {description ? (
        <Markdown text={description} />
      ) : (
        <Text dimColor>No Summary or Priority line in epic-overview.md</Text>
      )}
      <Box flexWrap="wrap" columnGap={2}>
        {documents.map(({ type, source }) =>
          source.kind === 'absent' ? (
            <Text dimColor>
              {source.note ? `${type.label} (${source.note})` : type.label}
            </Text>
          ) : (
            <Button
              key={`document-${type.id}`}
              label={type.label}
              onPress={() => browse(openDocument(type.id))}
            />
          ),
        )}
      </Box>
    </Box>
  )
}
