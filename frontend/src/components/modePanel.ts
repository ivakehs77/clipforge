import type { Mode } from '../api/types.ts'

/** Ids that tie a mode tab to the panel it controls. */
export const tabId = (mode: Mode) => `tab-${mode}`
export const panelId = 'mode-panel'
