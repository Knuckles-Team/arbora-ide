import { z } from 'zod'
import { isSecretPath } from '../../source'
import type { ShellRuntime } from '../shell'

/** The layout record: sizes and open paths, never file text and never a secret path (IDE-EDITOR-R001.6). */
export const LayoutRecordSchema = z.strictObject({
  schema_version: z.literal(1),
  workspace_id: z.string(),
  panel_sizes: z.strictObject({ tree: z.number().int().min(120).max(2000), panel: z.number().int().min(80).max(2000) }),
  open_paths: z.array(z.string()).max(200),
  keymap_profile: z.string(),
})
export type LayoutRecord = z.infer<typeof LayoutRecordSchema>

export const DEFAULT_SIZES = { tree: 240, panel: 220 } as const

export const layoutKey = (workspaceId: string): string => `ide.layout.${workspaceId}`

export function defaultLayout(workspaceId: string, keymapProfile = 'default'): LayoutRecord {
  return { schema_version: 1, workspace_id: workspaceId, panel_sizes: { ...DEFAULT_SIZES }, open_paths: [], keymap_profile: keymapProfile }
}

/** Load the layout of one workspace. A record that fails its schema, or names another workspace, is ignored. */
export async function loadLayout(shell: ShellRuntime, workspaceId: string, keymapProfile?: string): Promise<LayoutRecord> {
  const bytes = await shell.store().get(layoutKey(workspaceId))
  if (bytes) {
    try {
      const parsed = LayoutRecordSchema.safeParse(JSON.parse(new TextDecoder().decode(bytes)))
      if (parsed.success && parsed.data.workspace_id === workspaceId) return parsed.data
    } catch {
      /* a damaged record falls back to the default */
    }
  }
  return defaultLayout(workspaceId, keymapProfile)
}

export async function saveLayout(shell: ShellRuntime, layout: LayoutRecord): Promise<void> {
  const safe: LayoutRecord = { ...layout, open_paths: layout.open_paths.filter((p) => !isSecretPath(p)) }
  await shell.store().put(layoutKey(layout.workspace_id), new TextEncoder().encode(JSON.stringify(safe)))
}
