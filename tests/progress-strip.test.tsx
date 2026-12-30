import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import type { Files } from './sample-epics'
import { MALFORMED, NORMAL, serveFiles, START_EVENT, state, WITHOUT_SUMMARY } from './sample-epics'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const STATE = 'Epic-1/.scrum-state.json'
const PANE = 'epic-runner-details'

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

const pane = (placement: 'dock' | 'inline') =>
  ({
    plugin: 'epic-runner',
    component: 'Pane',
    requestId: PANE,
    props: {
      title: 'Details',
      isFocused: false,
      bodyColumns: placement === 'dock' ? 60 : 36,
      placement,
      scroll: { offset: 0, bodyRows: placement === 'dock' ? 40 : 12 },
      view: {},
    },
  }) as const

async function start($: Engine, on: On, entries: [string, string][]): Promise<Files> {
  const files: Files = new Map(entries)
  serveFiles(on, files)
  on('ui.scroll', () => ({}))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.close', () => ({ value: undefined }))
  on('tool.call', () => ({ result: 'ok' }))
  await $.session.start(START_EVENT)
  return files
}

const ALL = [...NORMAL, ...WITHOUT_SUMMARY, ...MALFORMED]
const marks = (drawn: unknown) =>
  JSON.stringify(drawn).match(/(?<="children":\[")[✓●○]/g)?.join('')

test('wide: lists epics and stories, and names every phase', async ($, on) => {
  await start($, on, ALL)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...band(120), surface })
    const epics = await ui.find({ type: 'Select', key: 'epic' })
    expect(epics?.props.value).toBe('Epic-1')
    expect(epics?.props.options).toEqual([
      { value: 'Epic-1', label: '● 1: User Authentication' },
      { value: 'Epic-2', label: '2: Search' },
      { value: 'Epic-3', label: '3' },
    ])
    const stories = await ui.find({ type: 'Select', key: 'story' })
    expect(stories?.props.value).toBe('2')
    expect(stories?.props.options).toEqual([
      { value: '1', label: '1: Login (completed)' },
      { value: '2', label: '● 2: Password Reset (planning)' },
      { value: '3', label: '3: Single Sign-On (pending)' },
    ])
    for (const text of ['✓ Epic', '✓ Groom', '○ Implement', '○ Test', '○ Review', '○ Ship']) {
      expect(await ui.find({ type: 'Text', text })).toBeDefined()
    }
    const current = await ui.find({ type: 'Text', text: '● Plan' })
    expect(current?.props.color).toBe('claude')
    await ui.unmount()
  }
})

test('narrow: keeps all seven marks and names only the current phase', async ($, on) => {
  await start($, on, NORMAL)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...band(36), surface })
    expect(await ui.find({ type: 'Text', text: '● Plan' })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Implement/ })).toBe(undefined)
    expect(marks(await ui.drawn())).toBe('✓✓●○○○○')
    await ui.unmount()
  }
})

test('picking changes the view and its phases, never the active mark', async ($, on) => {
  await start($, on, ALL)
  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  const drawn = async () => JSON.stringify(await ui.drawn())

  await ui.select({ key: 'story', value: '1' })
  expect(marks(await ui.drawn())).toBe('✓✓✓✓✓✓✓')
  await ui.select({ key: 'story', value: '3' })
  expect(marks(await ui.drawn())).toBe('○○○○○○○')
  expect(await drawn()).toContain('● 2: Password Reset (planning)')

  await ui.select({ key: 'epic', value: 'Epic-2' })
  expect(await drawn()).toContain('2: Filters (deferred)')
  expect(await drawn()).toContain('● 1: User Authentication')
  expect(await drawn()).not.toContain('● 1: Basic search')

  await ui.select({ key: 'epic', value: 'Epic-3' })
  expect(await drawn()).toContain('.scrum-state.json is not a valid JSON object')
  await ui.unmount()
})

test('follows the active story, also after going back to it', async ($, on) => {
  const files = await start($, on, ALL)
  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  files.set(STATE, state({ current_phase: 'implementing' }))
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect(await ui.find({ type: 'Text', text: '● Implement' })).toBeDefined()

  await ui.select({ key: 'epic', value: 'Epic-2' })
  await ui.select({ key: 'epic', value: 'Epic-1' })
  await ui.select({ key: 'story', value: '2' })
  files.set(STATE, state({ current_story: 3, current_phase: 'grooming' }))
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect((await ui.find({ type: 'Select', key: 'story' }))?.props.value).toBe('3')
  await ui.unmount()
})

test('a pending story says so while groomed, and an unknown phase shows as stored', async ($, on) => {
  const files = await start($, on, [
    [STATE, state({ current_story: 3, current_phase: 'grooming' })],
  ])
  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  expect(JSON.stringify(await ui.drawn())).toContain('● 3: Single Sign-On (pending)')
  expect(await ui.find({ type: 'Text', text: '● Groom' })).toBeDefined()

  files.set(STATE, state({ current_phase: 'review' }))
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect(JSON.stringify(await ui.drawn())).toContain('● 2: Password Reset (review)')
  expect(await ui.find({ type: 'Text', text: /^review$/ })).toBeDefined()
  await ui.unmount()
})

test('a picked story does not carry over when the active epic changes', async ($, on) => {
  const files = await start($, on, [[STATE, state()]])
  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  await ui.select({ key: 'story', value: '1' })
  files.set('Epic-2/.scrum-state.json', state({ updated_at: '2026-12-30' }))
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect((await ui.find({ type: 'Select', key: 'epic' }))?.props.value).toBe('Epic-2')
  expect((await ui.find({ type: 'Select', key: 'story' }))?.props.value).toBe('2')
  await ui.unmount()
})

test('draws nothing in a project without epics', async ($, on) => {
  await start($, on, [])
  const ui = await $.ui.mount({ ...band(120), surface: 'vscode' })
  expect(await ui.keepsBeneath()).toBe(true)
  await ui.unmount()
})

// The test kit cannot press the pane's X, so check that one by hand.
test('the Details button opens and closes the pane', async ($, on) => {
  await start($, on, NORMAL)
  const ui = await $.ui.mount({ ...band(36), surface: 'vscode' })
  const label = async () => (await ui.find({ key: 'details' }))?.text

  expect(await label()).toBe('Details')
  await ui.press({ key: 'details' })
  expect(await label()).toBe('Hide details')
  await ui.press({ key: 'details' })
  expect(await label()).toBe('Details')

  await ui.unmount()
})

for (const placement of ['dock', 'inline'] as const) {
  test(`${placement}: the pane shows the picked story and its documents`, async ($, on) => {
    await start($, on, NORMAL)
    const strip = await $.ui.mount({ ...band(120), surface: 'vscode' })
    const ui = await $.ui.mount({ ...pane(placement), surface: 'vscode' })
    const drawn = async () => JSON.stringify(await ui.drawn())

    expect(await drawn()).toContain('People can reset a forgotten password.')
    expect(await ui.find({ type: 'Button', text: 'Outline' })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: 'Plan' }))?.props.dimColor).toBe(true)

    await strip.select({ key: 'story', value: '1' })
    expect(await drawn()).toContain('People can sign in with email and password.')
    for (const [id, text] of [
      ['outline', 'Adds the login page.'],
      ['story', 'The login page.'],
      ['plan', 'Add src/login.ts'],
    ] as const) {
      await ui.press({ key: `document-${id}` })
      const markdown = await ui.find({ type: 'Markdown' })
      expect(String(markdown?.props.text)).toContain(text)
      await ui.press({ key: 'back' })
    }

    await ui.press({ key: 'document-plan' })
    await strip.select({ key: 'story', value: '3' })
    expect(await drawn()).toContain('People can sign in with their work account.')
    await ui.unmount()
    await strip.unmount()
  })
}

test('the pane says what is missing or malformed', async ($, on) => {
  const files = await start($, on, MALFORMED)
  const ui = await $.ui.mount({ ...pane('dock'), surface: 'vscode' })
  const drawn = async () => JSON.stringify(await ui.drawn())
  expect(await drawn()).toContain('.scrum-state.json is not a valid JSON object')

  files.set('Epic-3/.scrum-state.json', state())
  files.set('Epic-3/STORY-2-password-reset.md', ' ')
  await $.tool.call({ tool: 'Bash', command: 'true' })
  expect(await drawn()).toContain('epic-overview.md has no story sections')
  await ui.press({ key: 'document-story' })
  expect(await drawn()).toContain('STORY-2-password-reset.md is empty')
  await ui.unmount()
})
