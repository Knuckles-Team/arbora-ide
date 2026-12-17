import { fuzzyScore } from './fuzzy'

export interface Command {
  id: string
  title: string
  /** The chord that runs it, in the host notation (`Mod-Shift-p`). */
  chord?: string
  /** A command that cannot run now is listed disabled and does nothing. */
  enabled?: () => boolean
  run(): void | Promise<void>
}

/** The commands that panels, editor and review register (IDE-EDITOR-R001.5). `mountIde` owns the one registry. */
export class CommandRegistry {
  private readonly commands = new Map<string, Command>()

  register(command: Command): () => void {
    this.commands.set(command.id, command)
    return () => void this.commands.delete(command.id)
  }

  get(id: string): Command | undefined {
    return this.commands.get(id)
  }

  list(): Command[] {
    return [...this.commands.values()]
  }

  /** Commands that match the query, best first. An empty query lists them all in registration order. */
  search(query: string): Command[] {
    const scored = this.list().flatMap((c) => {
      const score = fuzzyScore(query, c.title)
      return score === null ? [] : [{ c, score }]
    })
    return query.trim() === '' ? scored.map((s) => s.c) : scored.sort((a, b) => b.score - a.score).map((s) => s.c)
  }

  /** Run one command by id. A disabled or unknown command does nothing and returns false. */
  async run(id: string): Promise<boolean> {
    const command = this.commands.get(id)
    if (!command || (command.enabled && !command.enabled())) return false
    await command.run()
    return true
  }
}
