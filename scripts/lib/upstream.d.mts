export function npmName(id: string): string
export interface UpstreamInput {
  registry: { allowedSpdx: string[]; projects: { id: string; tier: string; kind: string; spdx: string; pin: string; notice: string }[] }
  dependencies: Record<string, string>
  notices: string
  licenceOf: (npm: string) => string | undefined
  declarations: Record<string, string>
}
export function checkUpstream(input: UpstreamInput): { code: string; id: string }[]
