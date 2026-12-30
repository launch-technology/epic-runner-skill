// Helpers for text that came from a file.
import type { Loaded } from './types'

export type Fields = Record<string, unknown>

export const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Drops control characters, which Claude Code refuses to draw. */
export const cleanText = (text: string) =>
  text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')

export function parseJsonObject(json: string, file: string): Loaded<Fields> {
  try {
    const value: unknown = JSON.parse(json, (_, field: unknown) =>
      typeof field === 'string' ? cleanText(field) : field,
    )
    if (isFields(value)) return { kind: 'ok', value }
  } catch {
    // Reported below, as for JSON that is not an object.
  }
  return { kind: 'malformed', message: `${file} is not a valid JSON object` }
}
