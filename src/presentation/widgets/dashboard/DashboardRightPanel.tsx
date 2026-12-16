import { formatDate, formatNumber } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { IconAlertCircle, IconBell, IconUser } from '../../components/DashboardIcons'
import { APP_ID } from '../../../shared/constants/app'
import type { DashboardSummary } from '../../../application/use-cases/LoadDashboardSummaryUseCase'
import { card } from '../../theme/styles'

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

type Props = {
  summary: DashboardSummary
  showTenderError: boolean
}

export function DashboardRightPanel({ summary, showTenderError }: Props) {
  const t = useT(APP_ID)
  const { sla, delegation, unreadNotifications: unreadCount } = summary
  // Shares of the donut, in percent (0 when there is nothing to count).
  const share = (n: number) => (sla.total > 0 ? (n / sla.total) * 100 : 0)
  const pctOn = share(sla.onTrack)
  const pctWarn = share(sla.warning)
  const pctBreached = share(sla.breached)

  return (
    <aside className="flex flex-col gap-4">
      <div className="rounded-[18px] border border-aura-primary/25 bg-aura-primary-soft p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-aura-primary text-white">
            <IconUser className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-aura-text">{t('panel.delegation.title')}</h3>
            <p className="mt-2 text-xs text-aura-muted">{t('panel.delegation.coveredBy')}</p>
            <p className="text-sm font-semibold text-aura-text">{delegation.coveredBy}</p>
            <p className="mt-1 text-xs text-aura-muted">
              {t('panel.delegation.period', {
                from: formatDate(delegation.from, DAY),
                to: formatDate(delegation.to, DAY),
              })}
            </p>
            <button
              type="button"
              className="mt-2 cursor-pointer text-xs font-semibold text-[color:var(--aura-secondary-ink)] hover:underline"
            >
              {t('panel.viewDetails')}
            </button>
          </div>
        </div>
      </div>

      <div className={`${card} p-4`}>
        <div className="flex items-start gap-3">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-aura-secondary text-white">
            <IconBell className="h-5 w-5" />
            <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[0.6rem] font-bold">
              {formatNumber(unreadCount)}
            </span>
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-aura-text">{t('panel.notifications.title')}</h3>
            <button
              type="button"
              className="mt-2 cursor-pointer text-xs font-semibold text-[color:var(--aura-secondary-ink)] hover:underline"
            >
              {t('panel.notifications.viewAll')}
            </button>
          </div>
        </div>
      </div>

      <div className={`${card} p-4`}>
        <h3 className="text-sm font-semibold text-aura-text">{t('panel.sla.title')}</h3>
        <div className="mt-4 flex items-center gap-4">
          {/* Drawn as SVG, not a CSS gradient in a style attribute: the image's CSP is style-src 'self', which
              WebKit enforces for inline style attributes. Each ring segment is a circle of circumference 100. */}
          <div className="relative h-24 w-24 shrink-0">
            <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90" aria-hidden="true" focusable="false">
              <circle cx="18" cy="18" r="15.9155" fill="none" strokeWidth="4" className="stroke-aura-border" />
              {[
                { color: '#10b981', length: pctOn, start: 0 },
                { color: '#fbbf24', length: pctWarn, start: pctOn },
                { color: '#ef4444', length: pctBreached, start: pctOn + pctWarn },
              ].map(({ color, length, start }) =>
                length > 0 ? (
                  <circle key={color} cx="18" cy="18" r="15.9155" fill="none" strokeWidth="4" stroke={color} strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-start} />
                ) : null,
              )}
            </svg>
            <div className="absolute inset-2 flex flex-col items-center justify-center rounded-full bg-aura-surface text-center">
              <span className="text-lg font-bold text-aura-text">{formatNumber(sla.total)}</span>
              <span className="text-[0.6rem] text-aura-muted">{t('panel.sla.total')}</span>
            </div>
          </div>
          <ul className="space-y-1.5 text-xs text-aura-text">
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {t('panel.sla.onTrack', { count: sla.onTrack })}
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              {t('panel.sla.warning', { count: sla.warning })}
            </li>
            <li className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-red-500" />
              {t('panel.sla.breached', { count: sla.breached })}
            </li>
          </ul>
        </div>
      </div>

      {showTenderError ? (
        <div className="rounded-[18px] border border-red-200 bg-red-50 p-4 dark:border-red-500/45 dark:bg-transparent">
          <div className="flex gap-3">
            <IconAlertCircle className="h-8 w-8 shrink-0 text-red-600" />
            <div>
              <p className="text-sm font-semibold text-red-800 dark:text-red-300">
                {t('panel.tenderError.title')}
              </p>
              <p className="mt-1 text-xs text-red-700 dark:text-red-400/90">
                {t('panel.tenderError.body')}
              </p>
              <button
                type="button"
                className="mt-3 cursor-pointer rounded-lg border border-red-300 bg-aura-surface px-3 py-1.5 text-xs font-semibold text-red-800 dark:border-red-800 dark:text-red-300"
              >
                {t('panel.tenderError.action')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  )
}
