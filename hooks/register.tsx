import type { EngineInterface, Register } from 'claude-code'

import { START } from './browse'
import type { BrowsingChange } from './browse'
import { drawDetailsPane } from './details-pane'
import { readEpics, readView } from './epics'
import { drawStrip } from './strip'
import type { EpicsView } from './types'

const PANE = 'epic-runner-details'

let browsing = START
let view: EpicsView | null = null
let isPaneOpen = false
let latestRefresh = 0

async function refresh($: EngineInterface) {
  const thisRefresh = ++latestRefresh
  const read = await readView($, await readEpics($), browsing)
  // A slower, older read must not replace a newer one.
  if (thisRefresh !== latestRefresh) return
  view = read
  $.ui.invalidate('ui.render')
}

async function browse($: EngineInterface, change: BrowsingChange) {
  const before = browsing.documentId
  browsing = change(browsing)
  await refresh($)
  if (browsing.documentId === before) return
  // Not every app can scroll a pane, and it is only a nicety.
  await $.ui.scroll({ in: PANE, to: 'start' }).catch(() => undefined)
}

async function togglePane($: EngineInterface) {
  if (isPaneOpen) {
    await $.ui.close({ id: PANE })
    isPaneOpen = false
  } else {
    await refresh($)
    const { isPlaced } = await $.ui.open({ id: PANE, title: 'Details', closeOnEscape: true })
    isPaneOpen = isPlaced
  }
  $.ui.invalidate('ui.render')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  // Picks up changes made outside the session, such as a branch switch.
  on('prompt.submit', async ($, e, next) => {
    await refresh($)
    return next(e)
  })

  // The tools the workflow can update .epics with.
  on('tool.call', { tool: ['Write', 'Edit', 'Bash'] }, async ($, e, next) => {
    const result = await next(e)
    await refresh($)
    return result
  })

  // The X or Esc. The button's own close does not reach this hook.
  on('ui.close', { id: PANE }, async ($, e, next) => {
    const result = await next(e)
    isPaneOpen = false
    $.ui.invalidate('ui.render')
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    // No view means the project has no epics.
    if (view === null || e.props.hasSurvey) return next(e)
    return drawStrip(
      $.ui.resolve(e),
      view,
      e.props.bodyColumns,
      isPaneOpen,
      change => browse($, change),
      () => togglePane($),
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, ($, e) =>
    drawDetailsPane($.ui.resolve(e), view, change => browse($, change)),
  )
}
