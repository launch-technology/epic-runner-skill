// The documents a story can have, and how to find each one.
import { isFields, parseJsonObject } from './text'
import type {
  DocumentContext,
  DocumentSource,
  DocumentType,
  Loaded,
  StoryDocument,
} from './types'

/** To add a document type, add it here. */
export const DOCUMENTS: readonly DocumentType[] = [
  { id: 'outline', label: 'Outline', find: findOutline },
  {
    id: 'story',
    label: 'Story',
    find: ({ story, files }) => findFile(story.storyFile, files),
  },
  {
    id: 'plan',
    label: 'Plan',
    find: ({ story, files }) => findFile(story.planFile, files),
    toMarkdown: planToMarkdown,
  },
]

export const findDocuments = (context: DocumentContext): StoryDocument[] =>
  DOCUMENTS.map(type => ({ type, source: type.find(context) }))

function findOutline({ story, overview }: DocumentContext): DocumentSource {
  if (overview.kind !== 'ok') return { kind: 'absent', note: overview.message }
  const outline = overview.value.get(story.number)
  return outline
    ? { kind: 'text', text: outline.section }
    : { kind: 'absent', note: 'not in epic-overview.md' }
}

function findFile(name: string | null, files: string[]): DocumentSource {
  if (name === null) return { kind: 'absent', note: null }
  return files.includes(name)
    ? { kind: 'file', name }
    : { kind: 'absent', note: 'file missing' }
}

/** Plans are JSON: a heading for each field that is not empty. */
export function planToMarkdown(json: string, file: string): Loaded<string> {
  const plan = parseJsonObject(json, file)
  if (plan.kind !== 'ok') return plan

  const parts = Object.entries(plan.value).flatMap(([field, value]) => {
    const body = Array.isArray(value)
      ? value.map(item => `- ${inline(item)}`).join('\n')
      : inline(value)
    if (body === '') return []
    return field === 'feature_name' ? `# ${body}` : `## ${toLabel(field)}\n\n${body}`
  })
  return parts.length > 0
    ? { kind: 'ok', value: parts.join('\n\n') }
    : { kind: 'malformed', message: `${file} is an empty plan` }
}

const toLabel = (field: string) =>
  field.charAt(0).toUpperCase() + field.slice(1).replaceAll('_', ' ')

function inline(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value.trim()
  if (!isFields(value)) return JSON.stringify(value)
  return Object.entries(value)
    .map(([field, item]) => `**${toLabel(field)}**: ${inline(item)}`)
    .join('; ')
}
