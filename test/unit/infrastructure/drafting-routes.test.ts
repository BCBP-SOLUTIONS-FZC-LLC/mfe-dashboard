import { describe, expect, it } from 'vitest'
import { approvalPath, generationPath, sectionPath } from '../../../src/infrastructure/federation/draftingRoutes'

describe('drafting routes (LLM screen spec §4.2)', () => {
  it('builds the Section, run and approval paths under the workspace', () => {
    expect(sectionPath('/t/acme', 'T-9', 'S-1')).toBe('/t/acme/drafting/tenders/T-9/sections/S-1')
    expect(generationPath('/t/acme', 'T-9', 'S-1', 'G-3')).toBe('/t/acme/drafting/tenders/T-9/sections/S-1/generations/G-3')
    expect(approvalPath('/t/acme', 'T-9', 'D-2')).toBe('/t/acme/drafting/tenders/T-9/approve/D-2')
  })
  it('encodes ids', () => {
    expect(sectionPath('/t/acme', 'T/9', 'a b')).toBe('/t/acme/drafting/tenders/T%2F9/sections/a%20b')
  })
})
