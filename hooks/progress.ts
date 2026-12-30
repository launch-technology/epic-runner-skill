// Understands .scrum-state.json: its fields, older spellings and phases.
import { isFields, parseJsonObject } from './text'
import type { Epic, EpicProgress, Loaded, Phase, Story } from './types'

export const STATE_FILE = '.scrum-state.json'

export const PHASES: readonly Phase[] = [
  { id: 'epic-creation', label: 'Epic' },
  { id: 'grooming', label: 'Groom' },
  { id: 'planning', label: 'Plan' },
  { id: 'implementing', label: 'Implement' },
  { id: 'testing', label: 'Test' },
  { id: 'code-review', label: 'Review' },
  { id: 'shipping', label: 'Ship' },
]

// Spellings found in existing state files. The first name is the documented one.
const NUMBER_FIELDS = ['epic_number', 'epic']
const TITLE_FIELDS = ['epic_title', 'title']
const BRANCH_FIELDS = ['epic_branch', 'branch', 'current_branch']
const PHASE_NAMES = new Map([
  ['review', 'code-review'],
  ['done', 'completed'],
  ['complete', 'completed'],
])

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Files are named alone or with a path from the project root; keeps the name. */
const fileName = (value: unknown) => text(value).split('/').at(-1) || null

export function parseProgress(json: string): Loaded<EpicProgress> {
  const parsed = parseJsonObject(json, STATE_FILE)
  if (parsed.kind !== 'ok') return parsed
  const state = parsed.value

  const firstOf = (names: string[]) =>
    names.map(name => state[name]).find(value => value !== undefined && value !== null)

  const number = firstOf(NUMBER_FIELDS)
  if (typeof number !== 'number') {
    return { kind: 'malformed', message: `${STATE_FILE} has no epic number` }
  }

  const stories = parseStories(state.stories)
  const phase = text(state.current_phase)

  return {
    kind: 'ok',
    value: {
      number,
      title: text(firstOf(TITLE_FIELDS)),
      branch: text(firstOf(BRANCH_FIELDS)) || null,
      phase,
      phaseIndex: findPhase(PHASE_NAMES.get(phase) ?? phase),
      story: stories.find(story => story.number === state.current_story) ?? null,
      stories,
      updatedAt: Date.parse(text(state.updated_at)) || 0,
    },
  }
}

const findPhase = (name: string) =>
  name === 'completed' ? PHASES.length : PHASES.findIndex(({ id }) => id === name)

/** Skips entries that are damaged or repeat a number. */
function parseStories(value: unknown): Story[] {
  const entries: unknown[] = Array.isArray(value) ? value : []
  const stories: Story[] = []
  for (const entry of entries) {
    if (!isFields(entry) || typeof entry.number !== 'number') continue
    if (stories.some(({ number }) => number === entry.number)) continue
    stories.push({
      number: entry.number,
      title: text(entry.title),
      status: text(entry.status),
      storyFile: fileName(entry.story_file),
      planFile: fileName(entry.plan_file),
    })
  }
  return stories.sort((a, b) => a.number - b.number)
}

export function isCompleted({ progress }: Epic): boolean {
  if (progress.kind !== 'ok') return false
  const { phaseIndex, stories } = progress.value
  return (
    phaseIndex === PHASES.length ||
    (stories.length > 0 &&
      stories.every(({ status }) => ['completed', 'dropped', 'skipped'].includes(status)))
  )
}

/** SKILL.md's rule: the most recently updated epic that is not completed. */
export function pickActive(epics: Epic[]): Epic | null {
  const updatedAt = ({ progress }: Epic) =>
    progress.kind === 'ok' ? progress.value.updatedAt : 0
  const [active] = epics
    .filter(epic => epic.progress.kind === 'ok' && !isCompleted(epic))
    .sort((a, b) => updatedAt(b) - updatedAt(a) || b.number - a.number)
  return active ?? null
}

/** The story being worked on; a completed epic has none. */
export function currentStory(epic: Epic): Story | null {
  if (epic.progress.kind !== 'ok' || isCompleted(epic)) return null
  return epic.progress.value.story
}

/** Where a story is in PHASES; only the story being worked on has a phase stored. */
export function storyPhase(
  { phase, phaseIndex, story: current }: EpicProgress,
  story: Story | null,
): Pick<EpicProgress, 'phase' | 'phaseIndex'> {
  if (story?.status === 'completed') return { phase: '', phaseIndex: PHASES.length }
  if (story?.number === current?.number || story?.status === 'in-progress') {
    return { phase, phaseIndex }
  }
  return { phase: '', phaseIndex: -1 }
}
