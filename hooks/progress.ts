// Reads epic progress from .epics/Epic-N/.scrum-state.json. Never writes.
// No drawing here, so commands can reuse readProgress as well as the strip.
import type { EngineInterface } from 'claude-code'

export const PHASES = [
  { id: 'epic-creation', label: 'Epic' },
  { id: 'grooming', label: 'Groom' },
  { id: 'planning', label: 'Plan' },
  { id: 'implementing', label: 'Implement' },
  { id: 'testing', label: 'Test' },
  { id: 'code-review', label: 'Review' },
  { id: 'shipping', label: 'Ship' },
] as const

export type Story = { number: number; title: string; status: string }

export type EpicProgress = {
  number: number
  title: string
  /** The phase as the workflow names it; see PHASES. */
  phase: string
  /** Position in PHASES, or -1 for a phase this version does not know. */
  phaseIndex: number
  /** The current story, or null when the state file does not list it. */
  story: Story | null
  stories: Story[]
  /** Milliseconds since the epoch, 0 when missing or unreadable. */
  updatedAt: number
}

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Parses one state file; null when it is not a usable one. */
export function parseProgress(json: string): EpicProgress | null {
  let state: unknown
  try {
    state = JSON.parse(json)
  } catch {
    return null
  }
  if (!isFields(state)) return null

  // Files written before the current schema use `epic` and `title`.
  const number = state.epic_number ?? state.epic
  if (typeof number !== 'number') return null

  const stories = (Array.isArray(state.stories) ? state.stories : [])
    .filter(isFields)
    .map(story => ({
      number: Number(story.number),
      title: text(story.title),
      status: text(story.status),
    }))

  // `review` was renamed to `code-review` in 1.2.0.
  const phase =
    state.current_phase === 'review' ? 'code-review' : text(state.current_phase)

  return {
    number,
    title: text(state.epic_title ?? state.title),
    phase,
    phaseIndex: PHASES.findIndex(({ id }) => id === phase),
    story: stories.find(story => story.number === state.current_story) ?? null,
    stories,
    updatedAt: Date.parse(text(state.updated_at)) || 0,
  }
}

export function isCompleted({ phase, stories }: EpicProgress): boolean {
  return (
    phase === 'completed' ||
    (stories.length > 0 &&
      stories.every(({ status }) => status === 'completed' || status === 'dropped'))
  )
}

/** SKILL.md's rule: the most recently updated epic that is not completed. */
export function pickActive(epics: EpicProgress[]): EpicProgress | null {
  const [active] = epics
    .filter(epic => !isCompleted(epic))
    .sort((a, b) => b.updatedAt - a.updatedAt || b.number - a.number)
  return active ?? null
}

/** The active epic of this session's project, or null when there is none. */
export async function readProgress($: EngineInterface): Promise<EpicProgress | null> {
  const epicsDir = `${await $.session.root()}/.epics`
  // A project without .epics is the normal case, not an error.
  const entries = await $.fs.list(epicsDir).catch(() => [])

  const epics = await Promise.all(
    entries
      .filter(({ name }) => name.startsWith('Epic-'))
      .map(({ name }) =>
        $.fs
          .read(`${epicsDir}/${name}/.scrum-state.json`)
          .then(parseProgress, () => null),
      ),
  )
  return pickActive(epics.filter(epic => epic !== null))
}
