// No Tender route lists tenders by ID yet (LLD §15 item 27, WF-FE-Q): this implementation answers
// nothing, so every row reads "Tender details unavailable" with no partial-failure banner. Replace
// it here, and in `dependencies.ts`, when the route exists.
import type { TenderRepository } from '../../domain/repositories/workflow'

export const unavailableTenders: TenderRepository = {
  async byIds() {
    return new Map()
  },
}
