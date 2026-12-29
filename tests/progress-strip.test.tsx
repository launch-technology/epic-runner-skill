import { describe, expect, test } from 'claude-code/testing'

import { parseProgress, pickActive } from '../hooks/progress'

const state = (fields: object = {}) =>
  JSON.stringify({
    epic_number: 1,
    epic_title: 'User Authentication',
    updated_at: '2026-03-06T14:30:00Z',
    current_story: 2,
    current_phase: 'planning',
    stories: [
      { number: 1, title: 'Login', status: 'completed' },
      { number: 2, title: 'Password Reset', status: 'in-progress' },
    ],
    ...fields,
  })

const band = (bodyColumns: number) =>
  ({
    plugin: 'epic-runner',
    component: 'AbovePrompt',
    props: {
      hasSurvey: false,
      isCollapsed: false,
      isWorking: false,
      maxRows: 20,
      bodyColumns,
      scroll: { offset: 0, bodyRows: 19 },
      view: {},
    },
  }) as const

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const START = { cwd: '/work', surface: 'terminal', isInteractive: true } as const

// Answers the mod's file calls from `files`: epic directory name to state file.
function project(on: any, files: Map<string, string>) {
  on('session.root', () => ({ value: '/work' }))
  on('session.start', () => ({ cwd: '/work' }))
  on('fs.list', () =>
    files.size === 0
      ? { deny: 'ENOENT' }
      : {
          value: [...files.keys()].map(name => ({
            name,
            kind: 'dir',
            size: 0,
            mtimeMs: 0,
            isLink: false,
          })),
        },
  )
  on('fs.read', (_: unknown, e: { path: string }) => {
    const found = files.get(e.path.split('/').at(-2) ?? '')
    return found === undefined ? { deny: 'ENOENT' } : { value: found }
  })
}

describe('reading progress', () => {
  test('reads the documented schema', () => {
    const epic = parseProgress(state())
    expect(epic?.title).toBe('User Authentication')
    expect(epic?.story?.title).toBe('Password Reset')
    expect(epic?.phaseIndex).toBe(2)
  })

  test('reads older files: epic/title, the review phase, story 0', () => {
    const epic = parseProgress(
      JSON.stringify({
        epic: 14,
        title: 'File Storage',
        current_story: 0,
        current_phase: 'review',
        stories: [{ number: 0, title: 'Foundation', status: 'pending' }],
      }),
    )
    expect(epic?.number).toBe(14)
    expect(epic?.title).toBe('File Storage')
    expect(epic?.story?.title).toBe('Foundation')
    expect(epic?.phase).toBe('code-review')
  })

  test('ignores a file that is not a state file', () => {
    expect(parseProgress('{ "epic_number": 1,')).toBe(null)
    expect(parseProgress('null')).toBe(null)
    expect(parseProgress('{}')).toBe(null)
  })

  test('picks the latest unfinished epic, date-only timestamps included', () => {
    const epics = [
      state({ epic_number: 1, updated_at: '2026-12-28T23:00:00Z' }),
      state({ epic_number: 2, updated_at: '2026-12-29' }),
      state({ epic_number: 3, updated_at: '2026-12-30', current_phase: 'completed' }),
      state({
        epic_number: 4,
        updated_at: '2026-12-31',
        stories: [
          { number: 1, title: 'a', status: 'completed' },
          { number: 2, title: 'b', status: 'dropped' },
        ],
      }),
    ].map(json => parseProgress(json)!)
    expect(pickActive(epics)?.number).toBe(2)
  })
})

test('wide: names every phase and highlights the current one', async ($, on) => {
  project(on, new Map([['Epic-1', state()]]))
  await $.session.start(START)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...band(120), surface })
    for (const text of [
      'Epic 1: User Authentication',
      'Story 2: Password Reset',
      '✓ Epic',
      '✓ Groom',
      '○ Implement',
      '○ Test',
      '○ Review',
      '○ Ship',
    ]) {
      expect(await ui.find({ type: 'Text', text })).toBeDefined()
    }
    const current = await ui.find({ type: 'Text', text: '● Plan' })
    expect(current?.props.color).toBe('claude')
    await ui.unmount()
  }
})

test('narrow: keeps all seven marks and names only the current phase', async ($, on) => {
  project(on, new Map([['Epic-1', state()]]))
  await $.session.start(START)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...band(36), surface })
    expect(await ui.find({ type: 'Text', text: '● Plan' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Implement/ })).toBe(undefined)
    const drawn = JSON.stringify(await ui.drawn())
    expect(drawn.match(/[✓●○]/g)?.join('')).toBe('✓✓●○○○○')
    await ui.unmount()
  }
})

test('draws nothing without an active epic', async ($, on) => {
  const files = new Map<string, string>()
  project(on, files)
  on('prompt.submit', (_, e) => ({ text: e.text }))
  await $.session.start(START)

  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  expect(await ui.keepsBeneath()).toBe(true)

  files.set('Epic-1', state({ current_phase: 'completed' }))
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(await ui.find({ type: 'Text', text: /Epic 1/ })).toBe(undefined)
  await ui.unmount()
})

test('follows a state file changed by a tool call', async ($, on) => {
  const files = new Map([['Epic-1', state()]])
  project(on, files)
  on('tool.call', () => {
    files.set('Epic-1', state({ current_phase: 'implementing' }))
    return { result: 'ok' }
  })
  await $.session.start(START)

  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  expect(await ui.find({ type: 'Text', text: '● Plan' })).toBeDefined()
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect(await ui.find({ type: 'Text', text: '● Implement' })).toBeDefined()
  await ui.unmount()
})
