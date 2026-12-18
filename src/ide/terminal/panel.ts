import { type Channel, type WorkspaceSource } from '../../source'
import { TerminalSession, type TerminalId } from './session'

/** A workspace holds at most 8 terminals; the panel lists at most 8. */
export const MAX_TERMINALS = 8

export interface TerminalPanelOptions {
  source: WorkspaceSource
  workspaceId: string
  /** `desktop` hosts get a Detach button that raises the `detach` event. */
  detachable?: boolean
  onDetach?: () => void
  /** The style nonce of the host policy, given to the terminal's style elements. */
  cspNonce?: string
}

/**
 * The Terminal panel (IDE-EDITOR-R001.7). It opens no terminal without a person action: `open` is called by the
 * "New terminal" button and by a person's reattach.
 */
export class TerminalPanel {
  readonly element: HTMLElement
  private readonly sessions: TerminalSession[] = []
  private readonly bar: HTMLElement
  private readonly screens: HTMLElement
  private readonly status: HTMLElement
  private readonly options: TerminalPanelOptions
  private active: TerminalSession | null = null
  private counter = 0
  private resizeObserver: ResizeObserver | null = null

  constructor(options: TerminalPanelOptions) {
    this.options = options
    this.element = document.createElement('section')
    this.element.className = 'ide-terminal-panel'
    this.element.setAttribute('aria-label', 'Terminal')
    this.bar = document.createElement('div')
    this.bar.className = 'ide-terminal-bar'
    this.bar.setAttribute('role', 'tablist')
    this.screens = document.createElement('div')
    this.screens.className = 'ide-terminal-screens'
    this.status = document.createElement('div')
    this.status.className = 'ide-terminal-status'
    this.status.setAttribute('role', 'status')
    this.element.append(this.bar, this.status, this.screens)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.active?.fit())
      this.resizeObserver.observe(this.screens)
    }
    this.render()
  }

  list(): TerminalSession[] {
    return [...this.sessions]
  }
  get current(): TerminalSession | null {
    return this.active
  }

  /** Open a new terminal, or reattach to `terminalId`. A refusal shows its worded state on the new tab. */
  async open(terminalId?: TerminalId): Promise<TerminalSession> {
    for (const old of this.sessions.filter((s) => s.state === 'Refused')) this.closeTab(old)
    if (!terminalId && this.sessions.filter((s) => s.state !== 'Refused').length >= MAX_TERMINALS) {
      const refused = this.makeSession(this.sessions.length + 1)
      refused.apply({ type: 'Refuse', refusal: 'TERMINAL_LIMIT' })
      return this.add(refused)
    }
    const session = this.makeSession(++this.counter)
    this.add(session)
    await session.open(terminalId)
    this.render()
    return session
  }

  /** Reattach a closed terminal tab with its host terminal id. */
  async reattach(session: TerminalSession): Promise<void> {
    if (!session.terminalId) return
    await session.open(session.terminalId)
    this.render()
  }

  private makeSession(n: number): TerminalSession {
    return new TerminalSession({
      id: n,
      title: `Terminal ${n}`,
      parent: this.screens,
      cspNonce: this.options.cspNonce,
      changed: () => this.render(),
      openChannel: (terminalId) => this.openChannel(terminalId),
    })
  }

  private openChannel(terminalId?: TerminalId): Promise<Channel> {
    return this.options.source.openChannel('terminal', { workspace_id: this.options.workspaceId, ...(terminalId ? { terminal_id: terminalId } : {}) })
  }

  private add(session: TerminalSession): TerminalSession {
    if (!this.sessions.includes(session)) this.sessions.push(session)
    this.active = session
    this.render()
    return session
  }

  select(session: TerminalSession): void {
    this.active = session
    this.render()
    session.fit()
    session.focus()
  }

  /** Close a tab: the host terminal goes on running and can be reattached by id until it exits. */
  closeTab(session: TerminalSession): void {
    session.dispose()
    const i = this.sessions.indexOf(session)
    if (i >= 0) this.sessions.splice(i, 1)
    if (this.active === session) this.active = this.sessions[this.sessions.length - 1] ?? null
    this.render()
  }

  /** The worded state of the active terminal, for the status area and tests. */
  statusText(): string {
    return this.status.textContent ?? ''
  }

  private describe(session: TerminalSession): string {
    if (session.state === 'Refused' && session.refusal) return `${session.refusal.code}: ${session.refusal.message}`
    if (session.state === 'Exited' && session.exit) return `Exited with ${session.exit.kind === 'signal' ? 'signal' : 'code'} ${session.exit.value}.`
    if (session.state === 'Replaying') return 'Replaying the saved output.'
    if (session.state === 'Closed') return session.refusal ? `${session.refusal.code}: ${session.refusal.message}` : 'The terminal is detached.'
    if (session.state === 'Opening') return 'Opening the terminal.'
    return ''
  }

  private render(): void {
    this.bar.replaceChildren()
    for (const session of this.sessions) {
      const tab = document.createElement('button')
      tab.type = 'button'
      tab.className = 'ide-terminal-tab'
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-selected', String(session === this.active))
      tab.textContent = session.title
      tab.addEventListener('click', () => this.select(session))
      const close = document.createElement('button')
      close.type = 'button'
      close.className = 'ide-terminal-close'
      close.setAttribute('aria-label', `Close ${session.title}`)
      close.textContent = 'x'
      close.addEventListener('click', () => this.closeTab(session))
      this.bar.append(tab, close)
    }
    const add = document.createElement('button')
    add.type = 'button'
    add.className = 'ide-terminal-new'
    add.textContent = 'New terminal'
    add.addEventListener('click', () => void this.open())
    this.bar.append(add)
    if (this.options.detachable) {
      const detach = document.createElement('button')
      detach.type = 'button'
      detach.className = 'ide-terminal-detach'
      detach.textContent = 'Detach'
      detach.addEventListener('click', () => this.options.onDetach?.())
      this.bar.append(detach)
    }
    const active = this.active
    for (const s of this.sessions) {
      const el = s.element
      if (el) el.hidden = s !== active
    }
    this.status.textContent = active ? this.describe(active) : ''
    this.status.toggleAttribute('data-refused', Boolean(active && active.state === 'Refused'))
    if (active && active.state === 'Closed' && active.terminalId) {
      const again = document.createElement('button')
      again.type = 'button'
      again.className = 'ide-terminal-reattach'
      again.textContent = 'Reattach'
      again.addEventListener('click', () => void this.reattach(active))
      this.status.append(' ', again)
    }
  }

  /** Close every channel and instance. */
  dispose(): void {
    this.resizeObserver?.disconnect()
    for (const s of this.sessions.splice(0)) s.dispose()
    this.active = null
    this.element.remove()
  }
}
