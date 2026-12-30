// What the person is looking at. Never the progress itself: nothing here can
// change which epic or story is active.
import { currentStory, pickActive } from './progress'
import type { Epic, EpicsView, Story } from './types'

export type Browsing = {
  /** The chosen epic's `dir`; null follows the active epic. */
  epicDir: string | null
  /** The chosen story; null follows the epic's current story. */
  storyNumber: number | null
  /** The document being read, if any. */
  documentId: string | null
}

export type BrowsingChange = (browsing: Browsing) => Browsing

export const START: Browsing = { epicDir: null, storyNumber: null, documentId: null }

/** Picking the active epic follows it again. */
export const selectEpic =
  ({ active }: EpicsView, epicDir: string): BrowsingChange =>
  () => ({ ...START, epicDir: epicDir === active?.dir ? null : epicDir })

/** Picking the epic's current story follows it again. */
export const selectStory =
  ({ epic }: EpicsView, storyNumber: number): BrowsingChange =>
  ({ epicDir }) => ({
    ...START,
    epicDir,
    storyNumber: storyNumber === currentStory(epic)?.number ? null : storyNumber,
  })

export const openDocument =
  (documentId: string): BrowsingChange =>
  browsing => ({ ...browsing, documentId })

export const closeDocument: BrowsingChange = browsing => ({
  ...browsing,
  documentId: null,
})

/** The chosen epic, else the active one, else the newest. */
export function viewedEpic({ epicDir }: Browsing, epics: Epic[]): Epic | null {
  return epics.find(({ dir }) => dir === epicDir) ?? pickActive(epics) ?? epics.at(-1) ?? null
}

/** The chosen story, else the current one, else the first. */
export function viewedStory({ storyNumber }: Browsing, epic: Epic): Story | null {
  if (epic.progress.kind !== 'ok') return null
  const { stories } = epic.progress.value
  return (
    stories.find(({ number }) => number === storyNumber) ??
    currentStory(epic) ??
    stories[0] ??
    null
  )
}
