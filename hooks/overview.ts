// Understands epic-overview.md: its story sections.
import type { Loaded, Overview, StoryOutline } from './types'

export const OVERVIEW_FILE = 'epic-overview.md'

type Section = { level: number; title: string; heading: string; body: string }

export function parseOverview(markdown: string): Loaded<Overview> {
  const stories = new Map<number, StoryOutline>()
  for (const { level, title, heading, body } of splitSections(markdown)) {
    const number = level === 3 ? /^Story (\d+)\b/i.exec(title)?.[1] : undefined
    if (number === undefined || stories.has(Number(number))) continue
    stories.set(Number(number), {
      section: `${heading}\n\n${body}`.trim(),
      description: labelledLine(body, 'Summary') ?? labelledLine(body, 'Priority'),
    })
  }

  return stories.size > 0
    ? { kind: 'ok', value: stories }
    : { kind: 'malformed', message: `${OVERVIEW_FILE} has no story sections` }
}

/** Each heading with everything beneath it, up to the next of its level. */
function splitSections(markdown: string): Section[] {
  const lines = markdown.split('\n')
  const headings: { level: number; title: string; line: number }[] = []
  let isCode = false
  lines.forEach((text, line) => {
    if (/^\s*(```|~~~)/.test(text)) isCode = !isCode
    const match = isCode ? null : /^(#{1,6})\s+(.+?)\s*$/.exec(text)
    if (match) headings.push({ level: match[1]!.length, title: match[2]!, line })
  })

  return headings.map(({ level, title, line }, index) => {
    const next = headings.slice(index + 1).find(heading => heading.level <= level)
    return {
      level,
      title,
      heading: lines[line]!,
      body: lines
        .slice(line + 1, next?.line)
        .join('\n')
        .trim()
        // The rule some epics draw between stories.
        .replace(/\n\s*-{3,}$/, '')
        .trim(),
    }
  })
}

/** The rest of a line such as `**Summary**: ...`. */
function labelledLine(body: string, label: string): string | null {
  const match = new RegExp(`^\\*\\*${label}(?:\\*\\*:?|:\\*\\*)[ \\t]*(.+)$`, 'im').exec(body)
  return match?.[1]?.trim() || null
}
