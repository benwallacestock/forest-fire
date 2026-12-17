import { Chart, registerables } from 'chart.js'
import { useEffect, useMemo, useRef } from 'react'
import type { PersonAssignment } from '../lib/dashboard/types'
import type { ISODate } from '../lib/date/working-days'
import { personFractionOn } from '../lib/people/capacity'
import type { Person } from '../lib/people/types'
import { Avatar, Card, CardHead, cx, fmtNum, WeekDots } from './ui'

Chart.register(...registerables)

const INK_SOFT = '#78716c'
const FONT = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'

const TH = 'border-b border-border px-3 py-2 text-xs font-semibold whitespace-nowrap text-muted'
const TF = 'border-t border-border-strong p-3 align-middle font-bold'

interface Props {
  people: Person[]
  assignments: PersonAssignment[]
  /** Colour per person id — shared with avatars elsewhere so a person keeps one colour. */
  colors: Record<string, string>
  /** Working days the burnup chart uses on its x-axis — passed through verbatim so the two charts align. */
  days: ISODate[]
  /** Labels the burnup uses (same length as `days`). */
  labels: string[]
  /** Last day of the project. Days after it are forecast runway: drawn faded and left out of the totals. */
  targetDate: ISODate
}

export function CapacityPanel({ people, assignments, colors, days, labels, targetDate }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const chartRef = useRef<Chart | null>(null)
  const lookup = (id: string) => assignments.find((a) => a.personId === id)

  // Totals cover start → target only, matching what "expected by now" is measured against.
  const projectDays = useMemo(() => days.filter((d) => d <= targetDate), [days, targetDate])
  const hasRunway = projectDays.length < days.length

  const rows = useMemo(
    () =>
      people.map((p) => {
        const working = projectDays.reduce((s, d) => s + personFractionOn(p, lookup(p.id), d), 0)
        const off = projectDays.length - working
        return { person: p, working, off }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }),
    [people, assignments, projectDays],
  )
  const grandTotal = rows.reduce((s, r) => s + r.working, 0)
  const fmtDays = fmtNum

  useEffect(() => {
    if (!canvasRef.current) return
    chartRef.current?.destroy()
    chartRef.current = null

    const datasets = people.map((p) => ({
      label: p.name || 'Unnamed',
      data: days.map((d) => personFractionOn(p, lookup(p.id), d)),
      backgroundColor: days.map((d) => (d <= targetDate ? colors[p.id] : `${colors[p.id]}40`)),
      // White hairline keeps stacked segments and neighbouring days apart.
      borderColor: '#ffffff',
      borderWidth: 1,
      borderRadius: 2,
      stack: 'cap',
      categoryPercentage: 0.9,
      barPercentage: 1,
    }))

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: { labels, datasets },
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          // The table below is the legend — same colours, same order.
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1c1917',
            padding: 10,
            cornerRadius: 8,
            boxPadding: 4,
            titleFont: { size: 12, weight: 600, family: FONT },
            bodyFont: { size: 12, family: FONT },
            footerFont: { size: 12, weight: 400, family: FONT },
            callbacks: {
              label: (item) =>
                `${item.dataset.label}: ${item.parsed.y === 1 ? 'working' : (item.parsed.y ?? 0) > 0 ? 'half day' : 'off'}`,
              footer: (items) => {
                const total = items.reduce((s, it) => s + (it.parsed.y || 0), 0)
                const after = days[items[0]?.dataIndex ?? 0] > targetDate ? ' · after target' : ''
                return `${fmtNum(total)} person-day${total === 1 ? '' : 's'}${after}`
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            border: { color: '#d4cdc3' },
            ticks: {
              color: INK_SOFT,
              font: { size: 11, family: FONT },
              autoSkip: true,
              autoSkipPadding: 18,
              maxRotation: 0,
            },
          },
          y: {
            stacked: true,
            beginAtZero: true,
            border: { display: false },
            grid: { color: '#efebe6' },
            ticks: { stepSize: 1, color: INK_SOFT, font: { size: 11, family: FONT }, padding: 8 },
            title: { display: true, text: 'People working', color: INK_SOFT, font: { size: 11, family: FONT } },
          },
        },
      },
    })

    return () => {
      chartRef.current?.destroy()
      chartRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, assignments, days, labels, colors, targetDate])

  if (people.length === 0) return null

  return (
    <Card>
      <CardHead
        title="Team capacity"
        sub={
          <>
            <strong className="tabular-nums">{fmtDays(grandTotal)}</strong> person-day{grandTotal === 1 ? '' : 's'}{' '}
            between the start and target dates ({projectDays.length} working day{projectDays.length === 1 ? '' : 's'}) —
            this is what "expected by now" is measured against.
            {hasRunway && " Faded bars are after the target and aren't counted."}
          </>
        }
      />
      <div className="mb-4 h-[180px]">
        <canvas ref={canvasRef} />
      </div>
      <div className="-mx-3 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className={cx(TH, 'text-left')}>Person</th>
              <th className={cx(TH, 'text-left')}>Usual week</th>
              <th className={cx(TH, 'text-right tabular-nums')}>Days off</th>
              <th className={cx(TH, 'text-right tabular-nums')}>Person-days</th>
              <th className={cx(TH, 'text-left')}>Share of capacity</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const share = grandTotal > 0 ? (r.working / grandTotal) * 100 : 0
              const td = cx('p-3 align-middle', i < rows.length - 1 && 'border-b border-border')
              return (
                <tr key={r.person.id}>
                  <td className={td}>
                    <span className="flex items-center gap-3 font-semibold">
                      <Avatar name={r.person.name} color={colors[r.person.id]} />
                      {r.person.name || 'Unnamed'}
                    </span>
                  </td>
                  <td className={td}>
                    <span className="flex flex-wrap items-center gap-2">
                      <WeekDots value={r.person.weeklySchedule} />
                      <span className="text-muted">{r.person.weeklySchedule.length} days</span>
                    </span>
                  </td>
                  <td className={cx(td, 'text-right tabular-nums')}>{fmtDays(r.off)}</td>
                  <td className={cx(td, 'text-right tabular-nums')}>
                    <strong>{fmtDays(r.working)}</strong>
                  </td>
                  <td className={td}>
                    <span className="flex min-w-[140px] items-center gap-3">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-sunken">
                        <i
                          className="block h-full rounded-[3px]"
                          style={{ width: `${share}%`, background: colors[r.person.id] }}
                        />
                      </span>
                      <span className="text-muted tabular-nums">{Math.round(share)}%</span>
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td className={TF} colSpan={3}>
                Total
              </td>
              <td className={cx(TF, 'text-right tabular-nums')}>{fmtDays(grandTotal)}</td>
              <td className={TF} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  )
}
