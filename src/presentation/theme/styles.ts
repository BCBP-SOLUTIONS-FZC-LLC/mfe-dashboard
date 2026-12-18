// The shared look of this remote's pages, the same classes mfe-admin's screens use (its
// presentation/components/styles.ts), so a user moving between /dashboard and /admin sees one product:
// the card, the data table, the fields, the buttons, the drawer. One place, so every page matches.
// The one difference is `btnPrimary`: it is `bg-aura-secondary` (the violet that passes WCAG 2.1 AA with
// white text), where mfe-admin's is `bg-aura-primary`, which the shell recolours to #8b5cf6 (4.2:1).
export const card = 'rounded-[18px] border border-white/70 bg-aura-surface shadow-dash'
export const tableWrap = `${card} overflow-x-auto`
export const table = 'w-full min-w-[48rem] border-collapse text-start text-sm'
export const th = 'px-3 py-3 text-start text-xs font-semibold uppercase tracking-wide text-aura-muted'
export const tr = 'border-t border-aura-border transition-colors hover:bg-aura-hover'
export const td = 'px-3 py-3 align-middle'
export const tdMessage = 'px-4 py-8 text-center text-aura-muted'
// Fields: white, a thin border, a 6px radius, the border turns to the brand colour on focus.
export const input =
  'w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm font-normal text-aura-text outline-none ring-1 ring-transparent placeholder:font-normal placeholder:text-aura-placeholder placeholder:opacity-100 focus:border-aura-primary focus:ring-aura-primary/20'
export const pageTitle = 'text-xl font-semibold text-aura-text'
export const pageSubtitle = 'mt-1 text-sm text-aura-muted'
export const btnPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-aura-secondary px-4 py-2 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'
/** The Filters button: the outline button with the filter colour on its text and border. */
export const btnFilter =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-[var(--shell-filter-color,#8b5cf6)] bg-aura-surface px-3 py-1.5 text-sm font-medium text-[var(--shell-filter-color,#8b5cf6)] transition-colors hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50'
export const btnOutline =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-aura-border bg-aura-surface px-3 py-1.5 text-sm font-medium text-aura-text transition-colors hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50'
// A side drawer, as mfe-admin's Drawer: a scrim over the page and a panel on the end edge.
export const drawerScrim = 'fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]'
export const drawerPanel = 'fixed inset-y-0 end-0 z-50 flex h-full w-full flex-col border-s border-aura-border bg-aura-surface text-aura-text shadow-2xl'
