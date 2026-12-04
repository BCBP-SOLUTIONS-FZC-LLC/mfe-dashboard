import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FilterSelect } from '../../../src/presentation/pages/DashboardPage'
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconBell,
  IconBuilding,
  IconCalendar,
  IconChat,
  IconCheckCircle,
  IconChevronDown,
  IconChevronRight,
  IconClock,
  IconClose,
  IconDocument,
  IconDocumentMotion,
  IconEmptyDoc,
  IconEvidenceGrade,
  IconEye,
  IconFilter,
  IconGlobe,
  IconHome,
  IconLoading,
  IconLock,
  IconPalette,
  IconPowerSimple,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconSidebar,
  IconThemeMode,
  IconUser,
  IconUserSwap,
  IconUsers,
  KpiViewIcon,
  TicketTypeIcon,
} from '../../../src/presentation/components/DashboardIcons'
import { TicketRow } from '../../../src/presentation/widgets/dashboard/TicketRow'
import { ticketsInView } from '../../../src/domain/rules/views'
import { FIXTURE_TICKETS } from '../../../src/infrastructure/fixtures/tickets'

const ticketsForView = (view: string, canSeeAllTenders: boolean) => ticketsInView(FIXTURE_TICKETS, view, canSeeAllTenders)
import type { TicketItem } from '../../../src/domain/entities/ticket'

const views = ['my-tickets', 'awaiting-review', 'awaiting-approval', 'delegated', 'all-tenders'] as const

describe('presentational components', () => {
  it('renders every icon export', () => {
    const icons = [
      IconSidebar,
      IconSettings,
      IconHome,
      IconPowerSimple,
      IconSearch,
      IconBell,
      IconChevronDown,
      IconChevronRight,
      IconFilter,
      IconClose,
      IconRefresh,
      IconDocument,
      IconEye,
      IconCheckCircle,
      IconUserSwap,
      IconDocumentMotion,
      IconBuilding,
      IconUser,
      IconUsers,
      IconGlobe,
      IconPalette,
      IconThemeMode,
      IconCalendar,
      IconLock,
      IconChat,
      IconEvidenceGrade,
      IconClock,
      IconAlertCircle,
      IconAlertTriangle,
      IconLoading,
      IconEmptyDoc,
    ]
    render(
      <div>
        {icons.map((Icon, index) => (
          <Icon key={index} />
        ))}
        {views.map((view) => (
          <KpiViewIcon key={view} view={view} />
        ))}
        <TicketTypeIcon />
      </div>,
    )
    expect(document.querySelectorAll('svg').length).toBeGreaterThan(icons.length)
  })

  it('shows restricted, delegated, and unavailable ticket details', () => {
    const restricted = ticketsForView('my-tickets', true).find((ticket) => ticket.id === 'T-2001')!
    const unavailable = ticketsForView('my-tickets', true).find((ticket) => ticket.id === 'T-1015')!
    const delegated = ticketsForView('delegated', true)[0]!
    const bare: TicketItem = {
      ...unavailable,
      restricted: false,
      evidenceGrade: undefined,
      delegatedFrom: undefined,
      unreadComments: 0,
      tenderDetailsUnavailable: false,
      slaState: 'warning',
    }
    const { rerender } = render(<TicketRow ticket={restricted} />)
    expect(screen.getByText('Restricted')).toBeInTheDocument()
    expect(screen.getByText('Evidence Grade A')).toBeInTheDocument()
    rerender(<TicketRow ticket={unavailable} />)
    expect(screen.getByText(/Tender details unavailable/)).toBeInTheDocument()
    rerender(<TicketRow ticket={delegated} />)
    expect(screen.getByText(`From ${delegated.delegatedFrom}`)).toBeInTheDocument()
    rerender(<TicketRow ticket={bare} />)
    expect(screen.queryByText('Restricted')).not.toBeInTheDocument()
  })

  it('renders both filter select layouts', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <FilterSelect label="Role" value="all" onChange={onChange} options={[['all', 'All Roles'], ['Lead', 'Lead']]} />,
    )
    await user.selectOptions(screen.getByLabelText('Role'), 'Lead')
    expect(onChange).toHaveBeenCalledWith('Lead')
    rerender(
      <FilterSelect
        label="Status"
        value="all"
        stacked
        onChange={onChange}
        options={[['all', 'All Open']]}
      />,
    )
    expect(screen.getByLabelText('Status')).toBeInTheDocument()
  })
})
