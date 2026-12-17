import type { PlatformInfo } from './types'

/** The tagged union of host actions (IDE-PACKAGE-R001.2). */
export type IdeAction =
  | { type: 'theme'; theme: 'light' | 'dark' | 'high-contrast' }
  | { type: 'panel.show'; panel: string }
  | { type: 'review.open'; draft: string; hunk?: string }
  | { type: 'confirm.result'; id: string; approved: boolean }
  | { type: 'platform.update'; hardwareKeyboard: NonNullable<PlatformInfo['hardwareKeyboard']> }
  | { type: 'connection.update'; online: boolean }

export const ACTION_TYPES = ['theme', 'panel.show', 'review.open', 'confirm.result', 'platform.update', 'connection.update'] as const

export const THEMES = ['light', 'dark', 'high-contrast'] as const
