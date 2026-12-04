import type { SlaOverview, TicketItem } from '../entities/ticket'

/** How many of `tickets` are on track, at risk and breached. */
export function slaOverview(tickets: readonly TicketItem[]): SlaOverview {
  const count = (state: TicketItem['slaState']) => tickets.filter((t) => t.slaState === state).length
  const onTrack = count('on_track'), warning = count('warning'), breached = count('breached')
  // `none` (no due time) is left out of the total.
  return { total: onTrack + warning + breached, onTrack, warning, breached }
}
