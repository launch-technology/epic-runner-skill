// The only file that touches .epics on disk. It lists and reads, never writes.
import type { EngineInterface } from 'claude-code'

import { viewedEpic, viewedStory } from './browse'
import type { Browsing } from './browse'
import { findDocuments } from './documents'
import { OVERVIEW_FILE, parseOverview } from './overview'
import { parseProgress, pickActive, STATE_FILE } from './progress'
import { cleanText } from './text'
import type { Epic, EpicsView, Loaded, StoryDocument } from './types'

async function epicsPath($: EngineInterface) {
  return `${await $.session.root()}/.epics`
}

/** Every epic of this session's project, in ascending order. */
export async function readEpics($: EngineInterface): Promise<Epic[]> {
  const root = await epicsPath($)
  const names = await listNames($, root)
  const epics = await Promise.all(
    names.flatMap(dir => {
      const number = /^Epic-(\d+)$/.exec(dir)?.[1]
      return number === undefined ? [] : [readEpic($, root, dir, Number(number))]
    }),
  )
  return epics.sort((a, b) => a.number - b.number)
}

async function readEpic(
  $: EngineInterface,
  root: string,
  dir: string,
  number: number,
): Promise<Epic> {
  const state = await readText($, `${root}/${dir}`, STATE_FILE)
  return { dir, number, progress: parse(state, parseProgress) }
}

/** What the strip and pane show for `browsing`, or null when there are no epics. */
export async function readView(
  $: EngineInterface,
  epics: Epic[],
  browsing: Browsing,
): Promise<EpicsView | null> {
  const epic = viewedEpic(browsing, epics)
  if (epic === null) return null

  const dir = `${await epicsPath($)}/${epic.dir}`
  const [files, overviewText] = await Promise.all([
    listNames($, dir),
    readText($, dir, OVERVIEW_FILE),
  ])
  const overview = parse(overviewText, parseOverview)
  const story = viewedStory(browsing, epic)
  const documents = story ? findDocuments({ story, overview, files }) : []
  const open = documents.find(({ type }) => type.id === browsing.documentId)

  return {
    epics,
    active: pickActive(epics),
    epic,
    overview,
    story,
    documents,
    open: open
      ? { label: open.type.label, content: await readDocument($, dir, open) }
      : null,
  }
}

async function readDocument(
  $: EngineInterface,
  dir: string,
  { type, source }: StoryDocument,
): Promise<Loaded<string>> {
  if (source.kind === 'text') return { kind: 'ok', value: source.text }
  if (source.kind === 'absent') {
    return { kind: 'missing', message: source.note ?? `${type.label} does not exist yet` }
  }
  return parse(await readText($, dir, source.name), text =>
    type.toMarkdown ? type.toMarkdown(text, source.name) : { kind: 'ok', value: text },
  )
}

const parse = <T>(text: Loaded<string>, parser: (text: string) => Loaded<T>): Loaded<T> =>
  text.kind === 'ok' ? parser(text.value) : text

async function readText(
  $: EngineInterface,
  dir: string,
  file: string,
): Promise<Loaded<string>> {
  const path = `${dir}/${file}`
  try {
    const value = cleanText(await $.fs.read(path))
    return value.trim() === ''
      ? { kind: 'malformed', message: `${file} is empty` }
      : { kind: 'ok', value }
  } catch {
    const exists = await $.fs.exists(path).catch(() => false)
    return exists
      ? { kind: 'malformed', message: `${file} could not be read` }
      : { kind: 'missing', message: `${file} is missing` }
  }
}

/** The names in a folder; none when it does not exist, which is normal. */
async function listNames($: EngineInterface, dir: string): Promise<string[]> {
  const entries = await $.fs.list(dir).catch(() => [])
  return entries.map(({ name }) => name)
}
