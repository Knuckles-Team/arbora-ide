import './theme.css'
import { observeTheme, schemeOf } from './theme'
import './ide.css'
import { isCspNonce } from './types'
import { MOUNT_INITIAL, mountReduce, type MountEvent, type MountState } from './mount-machine'
import { RefusalError, describeRefusal, mapRefusal, refusalState, type Workspace } from '../source'
import type { IdeAction } from './actions'
import { BufferStore } from './buffer/buffer-store'
import { ContextPublisher } from './context-publisher'
import { IdeEmitter } from './events'
import { CommandRegistry } from './commands/registry'
import { createShellRuntime } from './shell'
import { GrammarRegistry } from './syntax/grammar-registry'
import { ViewerRegistry } from './viewers/registry'
import { TerminalPanel } from './terminal/panel'
import { ConfirmBroker } from './workbench/confirm'
import { Workbench } from './workbench/workbench'
import type { IdeHandle, IdeSnapshot, MountOptions } from './types'

export { HOST_CONTRACT_MAJOR } from './contract'
export { CSP_NONCE_PATTERN, IDE_EVENT_NAMES, isCspNonce } from './types'
export type { IdeAction } from './actions'
export type {
  AgentRequest,
  ConfirmRequest,
  ConnectionState,
  IdeEventName,
  IdeEvents,
  IdeHandle,
  IdeListener,
  IdeSnapshot,
  KeymapProfile,
  KeyRowLayout,
  MountOptions,
  PlanPreview,
  PlatformInfo,
  ShellBridge,
  ShellCapability,
  ViewerEntry,
} from './types'

/**
 * Mount the editor in `container` (IDE-PACKAGE-R001.2). This is the one place that builds the components of the
 * editor (IDE-EDITOR-R009): the buffer store, the terminal panel, the workbench, the confirm broker and the context
 * publisher. Everything the editor reads or writes goes through `options.source`.
 */
export function mountIde(container: HTMLElement, options: MountOptions): IdeHandle {
  const { source } = options
  const cspNonce = isCspNonce(options.cspNonce) ? options.cspNonce : undefined
  const emitter = new IdeEmitter()
  const shell = createShellRuntime(options.shell)
  const grammars = new GrammarRegistry()
  const commands = new CommandRegistry()
  const stopGrammarDiagnostics = grammars.onDiagnostic((d) => workbench?.showBanner(`Syntax highlighting for ${d.language} is unavailable. The file shows as plain text.`))
  const placeholder = document.createElement('div')
  placeholder.className = 'ide-loading'
  placeholder.setAttribute('role', 'status')
  placeholder.textContent = 'Opening the workspace.'
  container.append(placeholder)

  /** The handle lifecycle as data, moved only by `mountReduce`. */
  let mount: MountState = MOUNT_INITIAL
  let workspace: Workspace | null = null
  const move = (event: MountEvent): boolean => {
    const result = mountReduce(mount, event)
    if (result.ok) mount = result.state
    return result.ok
  }
  const disposed = (): boolean => mount.kind === 'Disposed'
  const layout: 'wide' | 'compact' = options.layout === 'compact' ? 'compact' : 'wide'
  let theme: string = schemeOf(container.getAttribute('data-theme'))
  // The host may also change the scheme by setting data-theme on the container.
  const stopTheme = observeTheme(container, (scheme) => {
    theme = scheme
    workbench?.setTheme(theme)
  })
  let workbench: Workbench | null = null
  let store: BufferStore | null = null
  let terminals: TerminalPanel | null = null
  let confirm: ConfirmBroker | null = null
  let context: ContextPublisher | null = null
  const queued: (() => void)[] = []

  async function resolveWorkspace(): Promise<Workspace> {
    if (options.workspaceId) return source.invoke('workspace.get', { workspace_id: options.workspaceId })
    const list = await source.invoke('workspace.list', {})
    const found = list.workspaces.find((w) => w.state === 'Ready') ?? list.workspaces[0]
    if (!found) throw new RefusalError(refusalState('WORKSPACE_NOT_FOUND'))
    return found
  }

  /** The chords the door reports as reserved for this workspace. An absent capability answer reserves none. */
  async function capabilities(workspaceId: string): Promise<{ reserved: string[]; profiles: string[] }> {
    try {
      const caps = await source.invoke('workspace.capabilities.get', { workspace_id: workspaceId })
      return { reserved: caps.reserved_shortcuts, profiles: caps.keybinding_profiles }
    } catch (error) {
      if (error instanceof RefusalError) return { reserved: [], profiles: [] }
      throw error
    }
  }

  const ready: Promise<void> = (async () => {
    try {
      const ws = await resolveWorkspace()
      if (disposed()) return
      workspace = ws
      move({ type: 'WorkspaceResolved', workspace_id: ws.id })
      const { reserved, profiles } = await capabilities(ws.id)
      if (disposed()) return
      const files = source.fileStore(ws.id)
      store = new BufferStore(files, { readOnly: source.isDemo })
      confirm = new ConfirmBroker(container, emitter)
      terminals = new TerminalPanel({
        source,
        workspaceId: ws.id,
        detachable: options.platform?.kind === 'desktop',
        cspNonce,
        onDetach: () => emitter.emit('detach', { panel: 'terminal' }),
      })
      workbench = new Workbench({
        container,
        source,
        workspace: ws,
        files,
        store,
        terminals,
        shell,
        viewers: new ViewerRegistry(options.viewers),
        grammars,
        commands,
        keymapProfiles: profiles,
        emitter,
        confirm,
        layout: options.layout ?? 'auto',
        platform: options.platform,
        cspNonce,
        keymap: { ...options.keymap, reserved: [...(options.keymap?.reserved ?? []), ...reserved] },
        onContextChange: () => context?.notify(),
      })
      context = new ContextPublisher({ workspace: ws, source, emitter, input: () => workbench!.contextInput() })
      placeholder.remove()
      workbench.setTheme(theme)
      if (options.platform?.hardwareKeyboard !== undefined) workbench.setHardwareKeyboard(options.platform.hardwareKeyboard)
      emitter.emit('connection', { state: 'Online' })
      await workbench.start()
      move({ type: 'WorkbenchStarted' })
      for (const run of queued.splice(0)) run()
    } catch (error) {
      const state = error instanceof RefusalError ? error.state : mapRefusal(error)
      move({ type: 'Refuse', code: state.code, message: describeRefusal(state) })
      placeholder.setAttribute('role', 'alert')
      placeholder.textContent = `${state.code}: ${state.message}`
    }
  })()

  const afterReady = (run: () => void): void => {
    if (workbench) run()
    else queued.push(run)
  }

  const handle: IdeHandle = {
    async open(path) {
      await ready
      if (!workbench) throw new RefusalError(refusalState(mount.kind === 'Refused' ? mount.code : 'WORKSPACE_NOT_FOUND'))
      await workbench.openFile(path)
    },
    dispatch(action: IdeAction) {
      if (disposed()) return
      switch (action.type) {
        case 'theme':
          theme = action.theme
          afterReady(() => workbench?.setTheme(theme))
          break
        case 'panel.show':
          afterReady(() => workbench?.showPanel(action.panel))
          break
        case 'confirm.result':
          confirm?.answer(action.id, action.approved)
          break
        case 'platform.update':
          afterReady(() => workbench?.setHardwareKeyboard(action.hardwareKeyboard))
          break
        case 'connection.update':
          afterReady(() => workbench?.setOnline(action.online))
          break
        case 'review.open':
          afterReady(() => {
            void source.invoke('workspace.changeset.get', { workspace_id: workspace!.id, draft_id: action.draft }).then(
              (draft) => emitter.emit('review', { workspace_id: draft.workspace_id, draft_id: draft.id, hunk_count: draft.hunk_count }),
              (error: unknown) => workbench?.showBanner(`${describeRefusal(mapRefusal(error), action.draft)}`),
            )
          })
          break
      }
    },
    getState(): IdeSnapshot {
      const snap = workbench?.snapshot()
      return {
        isDemo: source.isDemo,
        workspace,
        refusal: mount.kind === 'Refused' ? { code: mount.code, message: mount.message } : null,
        layout: snap?.layout ?? layout,
        connection: snap?.connection ?? 'Online',
        activePath: snap?.activePath ?? null,
        openPaths: snap?.openPaths ?? [],
        dirtyPaths: snap?.dirtyPaths ?? [],
        panel: snap?.panel ?? null,
        theme: snap?.theme ?? theme,
      }
    },
    on: (event, listener) => emitter.on(event, listener),
    dispose() {
      if (!move({ type: 'Dispose' })) return
      stopTheme()
      stopGrammarDiagnostics()
      context?.dispose()
      workbench?.dispose()
      terminals?.dispose()
      confirm?.dispose()
      store?.dispose()
      placeholder.remove()
      emitter.clear()
      queued.length = 0
    },
  }
  return handle
}
