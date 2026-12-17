import { channelReduce, type ChannelEvent, type ChannelMachineState } from '../../src/source/channel-machine'
import { describeMachine } from '../support-machine'

// spec: IDE-PACKAGE-R002.2
describeMachine<ChannelMachineState, ChannelEvent>('channel', {
  doc: 'specs/package/data-model.md',
  heading: 'channel',
  refusal: 'CHANNEL_STATE_ILLEGAL',
  reduce: channelReduce,
  state: (kind) => {
    switch (kind) {
      case 'Resuming':
        return { kind, deadline: 1000, attempt: 1 }
      case 'Closed':
        return { kind, refusal: null }
      default:
        return { kind } as ChannelMachineState
    }
  },
  event: (type) => {
    switch (type) {
      case 'Refused':
      case 'Revoked':
        return { type, refusal: 'WORKSPACE_FORBIDDEN' } as ChannelEvent
      case 'Dropped':
        return { type, deadline: 2000 }
      default:
        return { type } as ChannelEvent
    }
  },
})
