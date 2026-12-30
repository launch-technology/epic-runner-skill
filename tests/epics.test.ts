import { describe, expect, test } from 'claude-code/testing'

import { START, viewedEpic, viewedStory } from '../hooks/browse'
import { findDocuments, planToMarkdown } from '../hooks/documents'
import { parseOverview } from '../hooks/overview'
import { isCompleted, parseProgress, PHASES, pickActive, storyPhase } from '../hooks/progress'
import type { Epic, Loaded } from '../hooks/types'
import { MALFORMED, NORMAL, OVERVIEW, state, WITHOUT_SUMMARY } from './sample-epics'

function valueOf<T>(loaded: Loaded<T>): T {
  if (loaded.kind !== 'ok') throw new Error(loaded.message)
  return loaded.value
}

const epic = (json: string): Epic => {
  const progress = parseProgress(json)
  const number = progress.kind === 'ok' ? progress.value.number : 0
  return { dir: `Epic-${number}`, number, progress }
}

const sample = (files: [string, string][], path: string) => new Map(files).get(path)!

describe('field names in state files', () => {
  const parse = (fields: object) => valueOf(parseProgress(JSON.stringify(fields)))

  for (const name of ['epic_number', 'epic']) {
    test(`epic number from "${name}"`, () => {
      expect(parse({ [name]: 14 }).number).toBe(14)
    })
  }
  for (const name of ['epic_title', 'title']) {
    test(`title from "${name}"`, () => {
      expect(parse({ epic: 1, [name]: 'File Storage' }).title).toBe('File Storage')
    })
  }
  for (const name of ['epic_branch', 'branch', 'current_branch']) {
    test(`branch from "${name}"`, () => {
      expect(parse({ epic: 1, [name]: 'epic/one' }).branch).toBe('epic/one')
    })
  }
  test('a branch that is null, empty or absent', () => {
    expect(parse({ epic: 1, current_branch: null }).branch).toBe(null)
    expect(parse({ epic: 1, branch: '' }).branch).toBe(null)
    expect(parse({ epic: 1 }).branch).toBe(null)
  })
  test('the documented names win', () => {
    const both = parse({ epic: 1, epic_number: 2, title: 'old', epic_title: 'new' })
    expect(both.number).toBe(2)
    expect(both.title).toBe('new')
  })
  test('older phase names are kept as stored, and still understood', () => {
    const phaseOf = (current_phase: string) => {
      const { phase, phaseIndex } = parse({ epic: 1, current_phase })
      return [phase, phaseIndex]
    }
    expect(phaseOf('review')).toEqual(['review', 5])
    expect(phaseOf('done')).toEqual(['done', PHASES.length])
    expect(phaseOf('complete')).toEqual(['complete', PHASES.length])
    expect(phaseOf('backlog')).toEqual(['backlog', -1])
  })
  test('story and plan files named alone or with a path', () => {
    const [login, reset, sso] = valueOf(parseProgress(state())).stories
    expect(login?.storyFile).toBe('STORY-1-login.md')
    expect(reset?.storyFile).toBe('STORY-2-password-reset.md')
    expect(sso?.storyFile).toBe(null)
  })
})

describe('state files', () => {
  test('a normal one', () => {
    const progress = valueOf(parseProgress(state()))
    expect(progress.story?.title).toBe('Password Reset')
    expect(progress.phaseIndex).toBe(2)
  })

  test('story 0 can be current', () => {
    const progress = valueOf(
      parseProgress(state({ current_story: 0, stories: [{ number: 0, title: 'Foundation' }] })),
    )
    expect(progress.story?.title).toBe('Foundation')
  })

  test('damaged ones are malformed, and never throw', () => {
    for (const json of [sample(MALFORMED, 'Epic-3/.scrum-state.json'), 'null', '[]', '{}']) {
      expect(parseProgress(json).kind).toBe('malformed')
    }
  })

  test('stories are in ascending order, without damaged or repeated ones', () => {
    const stories = [{ number: 2 }, { number: 1 }, { number: 1 }, 'b', { title: 'c' }, null]
    const progress = valueOf(parseProgress(state({ stories })))
    expect(progress.stories.map(({ number }) => number)).toEqual([1, 2])
  })

  test('a story is done, in the current phase, or not started', () => {
    const progress = valueOf(parseProgress(state()))
    const phases = progress.stories.map(story => storyPhase(progress, story).phaseIndex)
    expect(phases).toEqual([PHASES.length, 2, -1])
  })

  test('active is the latest unfinished epic', () => {
    const story = (status: string) => [{ number: 1, status }]
    const epics = [
      epic(state({ epic_number: 1, updated_at: '2026-12-28T23:00:00Z' })),
      epic(state({ epic_number: 2, updated_at: '2026-12-29' })),
      epic(state({ epic_number: 3, updated_at: '2026-12-30', current_phase: 'completed' })),
      epic(state({ epic_number: 4, updated_at: '2026-12-31', stories: story('skipped') })),
      epic('{'),
    ]
    expect(pickActive(epics)?.number).toBe(2)
    expect(isCompleted(epic(state({ stories: story('deferred') })))).toBe(false)
  })
})

describe('overviews', () => {
  test('a normal one', () => {
    const overview = valueOf(parseOverview(OVERVIEW))
    const login = overview.get(1)
    expect(login?.description).toBe('People can sign in with email and password.')
    expect(login?.section).toMatch(/^### Story 1: Login/)
    expect(login?.section).toMatch(/\*\*Dependencies\*\*: None$/)
    expect(overview.get(3)?.section).toMatch(/Last\.$/)
  })

  test('one without Summary lines', () => {
    const overview = valueOf(
      parseOverview(sample(WITHOUT_SUMMARY, 'Epic-2/epic-overview.md')),
    )
    expect(overview.get(1)?.description).toBe('Only story that matters.')
    expect(overview.get(2)).toBe(undefined)
  })

  test('headings inside a code block do not count', () => {
    const overview = valueOf(parseOverview('### Story 1: A\n\n```\n## Not a heading\n```\n\nEnd.'))
    expect(overview.get(1)?.section).toMatch(/End\.$/)
  })

  test('a damaged one is malformed', () => {
    expect(parseOverview(sample(MALFORMED, 'Epic-3/epic-overview.md')).kind).toBe('malformed')
  })
})

describe('documents', () => {
  const overview = parseOverview(OVERVIEW)
  const { stories } = valueOf(parseProgress(state()))
  const files = NORMAL.map(([path]) => path.split('/')[1]!)
  const find = (index: number, names = files) =>
    findDocuments({ story: stories[index]!, overview, files: names }).map(({ type, source }) => [
      type.label,
      source.kind,
    ])

  test('Outline, Story and Plan are always listed', () => {
    expect(find(0)).toEqual([['Outline', 'text'], ['Story', 'file'], ['Plan', 'file']])
    expect(find(1)).toEqual([['Outline', 'text'], ['Story', 'file'], ['Plan', 'absent']])
  })

  test('a story that is not groomed yet has only its outline', () => {
    expect(find(2)).toEqual([['Outline', 'text'], ['Story', 'absent'], ['Plan', 'absent']])
  })

  test('a named file that is not on disk is absent', () => {
    expect(find(0, [])).toEqual([['Outline', 'text'], ['Story', 'absent'], ['Plan', 'absent']])
  })

  test('a plan becomes Markdown, without its empty fields', () => {
    const json = sample(NORMAL, 'Epic-1/STORY-1-login_implementation_plan.json')
    expect(valueOf(planToMarkdown(json, 'plan.json'))).toBe(
      '# Login\n\n## Summary\n\nAdds sign-in.\n\n## Ui changes\n\n' +
        '- Add src/login.ts\n- **File**: src/app.ts; **Change**: Add a route',
    )
    expect(planToMarkdown('{', 'plan.json').kind).toBe('malformed')
  })
})

test('browsing starts on the active epic, else the newest', () => {
  const [one, two] = [epic(state()), epic(state({ epic_number: 2, current_phase: 'completed' }))]
  expect(viewedEpic(START, [one, two])?.number).toBe(1)
  expect(viewedEpic(START, [two])?.number).toBe(2)
  expect(viewedEpic(START, [])).toBe(null)
  expect(viewedStory(START, one)?.number).toBe(2)
  expect(viewedStory(START, two)?.number).toBe(1)
})
