// Where the drafting remote lives, for links from a task into drafting (LLM screen spec §4.2): the shell mounts it at
// /t/<slug>/drafting/*, and navigation between remotes goes through the shell's router (SDK /nav).
export const DRAFTING_REMOTE = 'drafting'

const seg = encodeURIComponent

/** The Section's drafting page: `/t/acme/drafting/tenders/T-9/sections/S-1`. */
export const sectionPath = (prefix: string, tenderId: string, sectionRef: string): string =>
  `${prefix}/drafting/tenders/${seg(tenderId)}/sections/${seg(sectionRef)}`

/** A generation run of the Section: `…/sections/S-1/generations/G-3`. */
export const generationPath = (prefix: string, tenderId: string, sectionRef: string, generationId: string): string =>
  `${sectionPath(prefix, tenderId, sectionRef)}/generations/${seg(generationId)}`

/** The Deliverable's approval page: `/t/acme/drafting/tenders/T-9/approve/D-2`. */
export const approvalPath = (prefix: string, tenderId: string, deliverableId: string): string =>
  `${prefix}/drafting/tenders/${seg(tenderId)}/approve/${seg(deliverableId)}`
