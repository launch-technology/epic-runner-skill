import type { EngineInterface, Register } from 'claude-code'

import { readProgress } from './progress'
import type { EpicProgress } from './progress'
import { drawStrip } from './strip'

let progress: EpicProgress | null = null

async function refresh($: EngineInterface) {
  progress = await readProgress($)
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

  // The tools the workflow can update a state file with.
  on('tool.call', { tool: ['Write', 'Edit', 'Bash'] }, async ($, e, next) => {
    const result = await next(e)
    await refresh($)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (progress === null || e.props.hasSurvey) return next(e)
    return drawStrip($.ui.resolve(e), progress, e.props.bodyColumns)
  })
}
