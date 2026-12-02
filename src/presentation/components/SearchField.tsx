import { input } from '../theme/styles'
import { IconSearch } from './DashboardIcons'

/**
 * A search box for the page it sits on (the shell's header has no search, so each page owns its own). The
 * accessible name is the label, not only the placeholder.
 */
export function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <div className="relative min-w-[12rem] flex-1 md:max-w-xl">
      <IconSearch className="pointer-events-none absolute start-3.5 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-aura-muted" />
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={label}
        className={`${input} ps-10`}
      />
    </div>
  )
}
