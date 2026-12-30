// Small sample .epics folders, held as text because tests have no real disk.
import type { On } from 'claude-code'

/** Path inside .epics to file content. */
export type Files = Map<string, string>

export const state = (fields: object = {}) =>
  JSON.stringify({
    epic_number: 1,
    epic_title: 'User Authentication',
    epic_branch: 'epic/epic-1-user-authentication',
    updated_at: '2026-03-06T14:30:00Z',
    current_story: 2,
    current_phase: 'planning',
    stories: [
      {
        number: 1,
        title: 'Login',
        status: 'completed',
        story_file: 'STORY-1-login.md',
        plan_file: 'STORY-1-login_implementation_plan.json',
      },
      {
        number: 2,
        title: 'Password Reset',
        status: 'in-progress',
        story_file: '.epics/Epic-1/STORY-2-password-reset.md',
        plan_file: null,
      },
      { number: 3, title: 'Single Sign-On', status: 'pending', story_file: null, plan_file: null },
    ],
    ...fields,
  })

export const OVERVIEW = `# Epic 1: User Authentication

## Goal

Today anyone can open the app. This epic adds accounts.

## Story Order

### Story 1: Login

**Summary**: People can sign in with email and password.
**Priority**: First, since everything needs accounts.
Adds the login page.
**Dependencies**: None

---

### Story 2: Password Reset

**Summary**: People can reset a forgotten password.
**Priority**: Second.
**Dependencies**: Story 1

### Story 3: Single Sign-On

**Summary**: People can sign in with their work account.
**Priority**: Last.

## Shared Context for Story Detailing

- src/login.ts
`

/** A normal epic; story 3 is not groomed yet. */
export const NORMAL: [string, string][] = [
  ['Epic-1/.scrum-state.json', state()],
  ['Epic-1/epic-overview.md', OVERVIEW],
  ['Epic-1/STORY-1-login.md', '# Story 1: Login\n\nThe login page.'],
  [
    'Epic-1/STORY-1-login_implementation_plan.json',
    JSON.stringify({
      feature_name: 'Login',
      summary: 'Adds sign-in.',
      ui_changes: ['Add src/login.ts', { file: 'src/app.ts', change: 'Add a route' }],
      open_questions: [],
    }),
  ],
  ['Epic-1/STORY-2-password-reset.md', '# Story 2: Password Reset'],
]

/** Written before Summary lines existed; its epic is completed. */
export const WITHOUT_SUMMARY: [string, string][] = [
  [
    'Epic-2/.scrum-state.json',
    JSON.stringify({
      epic: 2,
      title: 'Search',
      current_phase: 'done',
      stories: [
        { number: 1, title: 'Basic search', status: 'completed' },
        { number: 2, title: 'Filters', status: 'deferred' },
      ],
    }),
  ],
  [
    'Epic-2/epic-overview.md',
    `# Epic 2: Search

## Goal

People can search, e.g. by
name. Results are ranked.

### Story 1: Basic search

**Priority**: Only story that matters.
`,
  ],
]

/** Both files are damaged. */
export const MALFORMED: [string, string][] = [
  ['Epic-3/.scrum-state.json', '{ "epic_number": 3,'],
  ['Epic-3/epic-overview.md', 'Nothing useful here.'],
]

/** Answers the mod's file calls from `files`, as an .epics folder in /work. */
export function serveFiles(on: On, files: Files) {
  const inEpics = (path: string) => path.replace(/^\/work\/\.epics\/?/, '').replace(/\/$/, '')

  on('session.root', () => ({ value: '/work' }))
  on('session.start', () => ({ cwd: '/work' }))
  on('fs.list', (_, e) => {
    const dir = inEpics(e.path)
    const prefix = dir === '' ? '' : `${dir}/`
    const names = new Set(
      [...files.keys()]
        .filter(path => path.startsWith(prefix))
        .map(path => path.slice(prefix.length).split('/')[0]!),
    )
    if (names.size === 0) return { deny: 'ENOENT' }
    return {
      value: [...names].map(name => ({
        name,
        kind: files.has(prefix + name) ? ('file' as const) : ('dir' as const),
        size: 0,
        mtimeMs: 0,
        isLink: false,
      })),
    }
  })
  on('fs.read', (_, e) => {
    const found = files.get(inEpics(e.path))
    return found === undefined ? { deny: 'ENOENT' } : { value: found }
  })
  on('fs.exists', (_, e) => ({ value: files.has(inEpics(e.path)) }))
}

export const START_EVENT = { cwd: '/work', surface: 'terminal', isInteractive: true } as const
