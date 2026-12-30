// The shapes shared by the reading, browsing and drawing code.

/** Something read from .epics; when it is not usable, `message` says why. */
export type Loaded<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'missing' | 'malformed'; message: string }

export type Phase = {
  /** The name the state file uses. */
  id: string
  label: string
}

export type Story = {
  number: number
  title: string
  status: string
  /** File names inside the epic's folder; null until the workflow sets them. */
  storyFile: string | null
  planFile: string | null
}

/** The contents of one .scrum-state.json. */
export type EpicProgress = {
  number: number
  title: string
  /** Older files may hold the current story's branch here, not the epic's. */
  branch: string | null
  /** The phase exactly as stored. */
  phase: string
  /** Its position in PHASES: past the end when completed, -1 when unknown. */
  phaseIndex: number
  /** The current story, or null when the state file does not list it. */
  story: Story | null
  /** In ascending order. */
  stories: Story[]
  /** Milliseconds since the epoch, 0 when missing or unreadable. */
  updatedAt: number
}

/** One Epic-N folder. */
export type Epic = {
  /** The folder's name, which also identifies the epic. */
  dir: string
  number: number
  progress: Loaded<EpicProgress>
}

export type StoryOutline = {
  /** The story's whole section, heading included. */
  section: string
  /** Its Summary line, else its Priority line. */
  description: string | null
}

/** The stories described in one epic-overview.md, by number. */
export type Overview = Map<number, StoryOutline>

export type DocumentSource =
  | { kind: 'text'; text: string }
  | { kind: 'file'; name: string }
  /** `note` is set when it should exist but does not. */
  | { kind: 'absent'; note: string | null }

/** Where a document type may look for its content. */
export type DocumentContext = {
  story: Story
  overview: Loaded<Overview>
  /** Names of the files in the epic's folder. */
  files: string[]
}

export type DocumentType = {
  id: string
  label: string
  find: (context: DocumentContext) => DocumentSource
  /** Turns the file into Markdown; left out when it already is. */
  toMarkdown?: (text: string, file: string) => Loaded<string>
}

/** A document type looked up for one story. */
export type StoryDocument = { type: DocumentType; source: DocumentSource }

/** What the strip and pane show: the data the person's browsing selected. */
export type EpicsView = {
  /** In ascending order. */
  epics: Epic[]
  active: Epic | null
  epic: Epic
  overview: Loaded<Overview>
  /** The selected story and its documents. */
  story: Story | null
  documents: StoryDocument[]
  /** The document being read, if any. */
  open: { label: string; content: Loaded<string> } | null
}
