import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { ChartSeries } from '../lib/dashboard/chart-data'
import { toISO } from '../lib/date/working-days'
import type { StateBucket } from '../lib/linear/types'
import { readGoalOutcome } from './GoalsPanel'
import { cx, fmtDay, fmtNum } from './ui'

/** Status bands, bottom to top: shipped work first, so the shipped line sits on top of Done + In Staging. */
const BANDS: { key: StateBucket; label: string }[] = [
  { key: 'done', label: 'Done' },
  { key: 'staging', label: 'In Staging' },
  { key: 'review', label: 'In review' },
  { key: 'dev', label: 'In progress' },
  { key: 'blocked', label: 'Blocked' },
]
/** Order the series stores its cumulative bands in. */
const STORED_ORDER: StateBucket[] = ['blocked', 'dev', 'review', 'staging', 'done']

const INK = '#1c1917'
const MUTED = '#78716c'
const GUIDE = '#a8a29e'
const FAINT = '#d6d0c8'
const GRID = '#efebe6'
const RED = '#b91c1c'
const GREEN = '#15803d'
const HEIGHT = 380
/** The plot's top edge, and the height a goal's label needs above its mark. */
const TOP = 14
const LABEL_ROOM = 84
/** Room under the date labels for the strip of who's in each day. */
const TEAM_STRIP = 38
/** One entry in the key above the chart: a sample of the line, then what it is. */
const KEY_ITEM = 'inline-flex min-w-0 items-center gap-[7px]'
const DAY_FMT: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }

interface Props {
  series: ChartSeries
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.clientWidth)
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
function pts(n: number) {
  return `${fmtNum(n)} ${n === 1 ? 'pt' : 'pts'}`
}

/** Largest "nice" step that gives at most `maxTicks` gridlines up to `max`. */
function tickStep(max: number, maxTicks = 6): number {
  const pow = 10 ** Math.floor(Math.log10(Math.max(max, 1) / maxTicks))
  for (const m of [1, 2, 2.5, 5, 10]) if (max / (m * pow) <= maxTicks) return m * pow
  return 10 * pow
}

type Tone = 'good' | 'bad' | 'neutral'
type Goal = ChartSeries['goals'][number]

/**
 * The team's working time between two points on the chart, in person-days
 * (the days after `from`, up to and including `to`). With no team on the
 * dashboard there's nothing to measure, so it's the number of days.
 */
function effortBetween(series: ChartSeries, from: number, to: number): number {
  if (series.capacity.length === 0) return to - from
  let total = 0
  for (let i = from + 1; i <= to; i++) total += series.capacity[i] ?? 0
  return total
}

/**
 * Everything the chart says about the goal: the point to hit (target scope on
 * the target date), where the forecast lands, and the sentence that sums it up.
 */
export function readGoal(series: ChartSeries) {
  const { days, pace, scope, todayIdx: T, targetIdx: G } = series
  const target = series.scopeLines.find((l) => l.target)
  const goal = scope[G] ?? 0
  // Past the target date the finish line is whatever is in scope now.
  const finish = scope[Math.max(T, G)] ?? goal
  const shippedNow = pace[T] ?? 0
  const complete = finish > 0 && shippedNow >= finish
  const doneIdx = series.forecastDoneDate ? days.indexOf(series.forecastDoneDate) : -1

  // Fractional day at which the forecast reaches the finish line (null if it doesn't within what's drawn).
  let cross: number | null = null
  if (!complete && finish > 0) {
    for (let i = T + 1; i < days.length; i++) {
      const a = pace[i - 1] ?? 0
      const b = pace[i] ?? 0
      if (b >= finish) {
        cross = b > a ? i - 1 + (finish - a) / (b - a) : i
        break
      }
    }
  }
  const atTarget = T <= G ? (pace[G] ?? shippedNow) : shippedNow
  const hit = complete ? doneIdx >= 0 && doneIdx <= G : T <= G && atTarget >= goal
  const noForecast = !complete && series.forecastBasis === 'none'
  const tone: Tone = goal <= 0 || noForecast ? 'neutral' : hit ? 'good' : 'bad'

  // Rates are per person-day, the same unit as the velocity figure, or per day when the dashboard has no team.
  const daysLeft = effortBetween(series, T, G)
  const needPerDay = daysLeft > 0 ? (goal - shippedNow) / daysLeft : null
  const forecastPerDay = daysLeft > 0 ? (atTarget - shippedNow) / daysLeft : null

  const name = series.scopeLines.length > 1 && target ? target.label : 'the goal'
  const targetDay = fmtDay(days[G], DAY_FMT)
  const doneDay = doneIdx >= 0 ? fmtDay(days[doneIdx], DAY_FMT) : null
  const basis = 'At the current pace'
  const need =
    needPerDay !== null && needPerDay > 0
      ? `${fmtNum(needPerDay)} pts ${series.capacity.length > 0 ? 'per person-day' : 'a day'}`
      : null

  let title: string
  let detail: string
  if (goal <= 0) {
    title = 'Nothing estimated in the target yet'
    detail = "Once the target's tickets have estimates, the goal and forecast appear here."
  } else if (complete) {
    const diff = doneIdx - G
    title = 'Goal reached'
    detail = doneDay
      ? `Everything in ${name} shipped by ${doneDay}${diff < 0 ? `, ${plural(-diff, 'working day')} early` : diff > 0 ? `, ${plural(diff, 'working day')} after the target` : ', on the target date'}.`
      : `Everything in ${name} has shipped.`
  } else if (noForecast) {
    title = 'No forecast yet: nothing has shipped'
    detail = need ? `Hitting ${name} by ${targetDay} needs ${need} from here.` : `The target date was ${targetDay}.`
  } else if (T > G) {
    // Lead with lateness in days when there's a finish date; fall back to points when there isn't.
    title = doneDay
      ? `Target date missed: on course to finish ${plural(doneIdx - G, 'working day')} late`
      : `Target date missed: ${pts(finish - shippedNow)} still to ship`
    detail = doneDay
      ? `${basis}, ${name} is done ${doneDay} against a ${targetDay} target. ${pts(finish - shippedNow)} still to ship.`
      : `${basis}, ${name} isn't done within 4 weeks of the ${targetDay} target.`
  } else if (hit) {
    const early = doneIdx >= 0 ? G - doneIdx : 0
    title = `On track to hit the goal${early > 0 ? ` ${plural(early, 'day')} early` : ''}`
    detail = `${basis}, ${name} is done ${doneDay ?? `by ${targetDay}`}; the target is ${targetDay}.${need ? ` Only ${need} is needed.` : ''}`
  } else {
    const short = pts(goal - atTarget)
    title = doneDay
      ? `On course to finish ${plural(doneIdx - G, 'working day')} late`
      : `On course to miss the goal by ${short}`
    detail = doneDay
      ? `${basis}, ${name} is done ${doneDay} against a ${targetDay} target. On the target date it would be ${short} short`
      : `${basis}, ${name} isn't done within 4 weeks of the ${targetDay} target`
    detail += need ? `; hitting it needs ${need}.` : '.'
  }

  return {
    target,
    goal,
    finish,
    shippedNow,
    complete,
    doneIdx,
    cross,
    atTarget,
    hit,
    noForecast,
    tone,
    needPerDay,
    forecastPerDay,
    title,
    detail,
    targetDay,
    doneDay,
  }
}

export function BurnupChart({ series }: Props) {
  const [plotRef, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const g = useMemo(() => readGoal(series), [series])
  const outcome = g.tone === 'good' ? GREEN : g.tone === 'bad' ? RED : MUTED

  const { days, labels, todayIdx: T, targetIdx: G } = series
  const last = days.length - 1

  // Per-band points (the series stores them stacked in its own order).
  const bands = useMemo(() => {
    const raw = {} as Record<StateBucket, number[]>
    STORED_ORDER.forEach((k, ki) => {
      raw[k] = series.bandsByKey[k].map((v, i) => {
        if (v == null) return 0
        const below = ki > 0 ? (series.bandsByKey[STORED_ORDER[ki - 1]][i] ?? 0) : 0
        return Math.max(0, v - below)
      })
    })
    return raw
  }, [series])

  const yMax = useMemo(() => {
    // Room above the highest goal for its two-line label, so the label never sits against the plot's top edge.
    const highest = Math.max(0, ...series.goals.map((m) => Math.max(0, ...m.level.map((v) => v ?? 0))))
    const want = Math.max(series.targetYMax, highest / (1 - LABEL_ROOM / (HEIGHT - 48 - TOP)))
    // Not rounded up to a gridline: the room is for the label, and a whole extra step would squash the chart.
    return want
  }, [series.targetYMax, series.goals])

  // Pace needed: from today through each goal's target in turn, so an earlier date isn't skipped over.
  // A goal that's done, or whose date has already gone, has no pace that would still hit it.
  const need = useMemo(() => {
    const stops: [number, number][] = [[T, series.pace[T] ?? 0]]
    for (const m of series.goals) {
      const lv = m.level[T] ?? 0
      const [atIdx, atPts] = stops[stops.length - 1]
      if (m.complete || lv <= 0 || m.dueIdx <= atIdx || lv <= atPts) continue
      stops.push([m.dueIdx, lv])
    }
    return stops
  }, [series, T])
  // The rate to the next goal: what the team has to do now.
  const needEffort = need.length > 1 ? effortBetween(series, need[0][0], need[1][0]) : 0
  const needNext = needEffort > 0 ? (need[1][1] - need[0][1]) / needEffort : null
  const rateUnit = series.capacity.length > 0 ? ' / person-day' : '/day'
  const needGoal =
    need.length > 1 ? series.goals.find((m) => m.dueIdx === need[1][0] && (m.level[T] ?? 0) === need[1][1]) : undefined

  const L = 44
  const R = Math.max(L + 80, width - 16)
  const hasTeam = series.capacity.length > 0
  const H = HEIGHT + (hasTeam ? TEAM_STRIP : 0)
  const B = HEIGHT - 48
  const x = (i: number) => L + ((R - L) * i) / Math.max(last, 1)
  const y = (v: number) => B - ((B - TOP) * Math.min(v, yMax)) / yMax
  const path = (pts: [number, number][]) =>
    pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('')

  const els: ReactNode[] = []
  const halo = { stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' as const, paintOrder: 'stroke' }

  if (width > 0) {
    const gx = x(G)
    const tx = x(T)
    const ty = y(g.shippedNow)

    // After-target zone and grid.
    if (R - gx > 2) els.push(<rect key="after" x={gx} y={TOP} width={R - gx} height={B - TOP} fill="#faf7f3" />)
    const step = tickStep(yMax)
    for (let v = 0; v <= yMax + 1e-9; v += step) {
      els.push(<line key={`g${v}`} x1={L} y1={y(v)} x2={R} y2={y(v)} stroke={v === 0 ? FAINT : GRID} />)
      els.push(
        <text key={`gt${v}`} x={L - 10} y={y(v) + 4} textAnchor="end" fill={MUTED} fontSize={11}>
          {fmtNum(v)}
        </text>,
      )
    }
    if (R - gx > 96)
      els.push(
        <text key="afterText" x={R - 8} y={B - 9} textAnchor="end" fontSize={11} fill={GUIDE}>
          after target
        </text>,
      )

    // Status bands up to today, muted, labelled where they end.
    let base = Array(T + 1).fill(0) as number[]
    const bandLabels: { label: string; value: number; mid: number; height: number }[] = []
    BANDS.forEach(({ key, label }) => {
      const top = base.map((b, i) => b + (bands[key][i] ?? 0))
      const pts: [number, number][] = []
      for (let i = 0; i <= T; i++) pts.push([x(i), y(top[i])])
      for (let i = T; i >= 0; i--) pts.push([x(i), y(base[i])])
      els.push(
        <path
          key={`b-${key}`}
          d={`${path(pts)}Z`}
          fill={series.bucketColors[key]}
          fillOpacity={0.42}
          stroke="#fff"
          strokeWidth={1}
        />,
      )
      const value = bands[key][T] ?? 0
      if (value > 0)
        bandLabels.push({ label, value, mid: (y(top[T]) + y(base[T])) / 2, height: y(base[T]) - y(top[T]) })
      base = top
    })
    if (tx - L > 150) {
      bandLabels
        .filter((b) => b.height >= 14)
        .forEach((b) => {
          els.push(
            <text
              key={`bl-${b.label}`}
              x={tx - 9}
              y={b.mid + 4}
              fontSize={11}
              textAnchor="end"
              fill={INK}
              fillOpacity={0.72}
            >
              {b.label} <tspan fontWeight={600}>{fmtNum(b.value)}</tspan>
            </text>,
          )
        })
    }

    // Today hairline.
    els.push(<line key="today" x1={tx} y1={TOP} x2={tx} y2={B} stroke={FAINT} />)

    // Every goal is drawn the same way: its line, a target on its date, the day the forecast
    // (or the work) gets there, and the slack or overrun between the two.
    const several = series.goals.length > 1
    const toneOf = (m: Goal) => ({ good: GREEN, bad: RED, neutral: MUTED })[readGoalOutcome(m, series).tone]
    const marks: ReactNode[] = []
    // Where goal labels sit, so today's "shipped" label can stay out of their way.
    const labelSpots: [number, number][] = []
    type Box = [x: number, y: number, w: number, h: number]
    // Marks a label mustn't sit on: every target, every landing dot, and the labels already placed.
    const obstacles: Box[] = []
    const wanted: { id: string; at: number; ly: number; name: string; rest: string; verdict: string; tone: string }[] =
      []
    series.goals.forEach((m) => {
      const lv = m.level[T] ?? 0
      if (lv <= 0) return
      const color = several ? m.color : MUTED
      const ink = several ? m.color : INK
      const ly = y(lv)
      const dx = x(m.dueIdx)
      const tone = toneOf(m)
      const doneX = m.complete ? x(m.doneIdx) : m.cross !== null && m.cross <= last ? x(m.cross) : null
      const line = m.level.slice(0, T + 1).map((v, i) => [x(i), y(v ?? 0)] as [number, number])
      const endX = Math.max(dx, doneX ?? 0)
      if (endX > tx) line.push([endX, ly])
      els.push(<path key={`goal-line-${m.id}`} d={path(line)} fill="none" stroke={color} strokeWidth={1.5} />)
      // Date hairline from the target down to its flag on the axis.
      els.push(<line key={`goal-drop-${m.id}`} x1={dx} y1={ly} x2={dx} y2={B} stroke={GUIDE} strokeDasharray="2 4" />)
      // Slack or overrun between its date and the day it's done.
      if (doneX !== null && Math.abs(doneX - dx) > 1) {
        marks.push(
          <line
            key={`goal-gap-${m.id}`}
            x1={dx}
            y1={ly}
            x2={doneX}
            y2={ly}
            stroke={tone}
            strokeWidth={doneX < dx ? 4 : 2.5}
            strokeLinecap="round"
          />,
        )
      }
      // The target: this goal's scope on its date.
      marks.push(
        <circle key={`goal-t1-${m.id}`} cx={dx} cy={ly} r={8.5} fill="#fff" stroke={ink} strokeWidth={2.25} />,
        <circle key={`goal-t2-${m.id}`} cx={dx} cy={ly} r={4.6} fill="#fff" stroke={ink} strokeWidth={1.75} />,
        <circle key={`goal-t3-${m.id}`} cx={dx} cy={ly} r={1.8} fill={ink} />,
      )
      obstacles.push([dx - 11, ly - 11, 22, 22])
      // Its level line from today on, so no label is written across it.
      if (endX > tx) obstacles.push([tx, ly - 3, endX - tx, 6])
      const name = several ? m.label : 'Goal'
      const due = `due ${fmtDay(m.dueDate, DAY_FMT)}`
      if (doneX !== null && m.doneDate) {
        const diff = m.doneIdx - m.dueIdx
        if (diff <= 0) {
          marks.push(
            <circle key={`goal-done-${m.id}`} cx={doneX} cy={ly} r={7} fill={GREEN} stroke="#fff" strokeWidth={2} />,
            <path
              key={`goal-tick-${m.id}`}
              d={`M${doneX - 3.2} ${ly + 0.2}l2.3 2.4 4.1-4.800`}
              fill="none"
              stroke="#fff"
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />,
          )
        } else {
          marks.push(
            <circle key={`goal-done-${m.id}`} cx={doneX} cy={ly} r={5.5} fill="#fff" stroke={RED} strokeWidth={2.5} />,
          )
        }
        obstacles.push([doneX - 9, ly - 9, 18, 18])
        // One label where it lands: the name, then the day and how that compares with its date.
        wanted.push({
          id: m.id,
          at: doneX,
          ly,
          name,
          rest: `${m.complete ? 'Done ' : ''}${fmtDay(m.doneDate, DAY_FMT)} · `,
          verdict:
            diff > 0
              ? `${plural(diff, 'day')} late`
              : diff < 0
                ? `${plural(-diff, 'day')} ${m.complete ? 'early' : 'to spare'}`
                : 'on the day',
          tone,
        })
      } else {
        // Nowhere it lands (no forecast yet, or not in sight): the label goes on the target.
        wanted.push({
          id: m.id,
          at: dx,
          ly,
          name,
          rest: `${due} · `,
          verdict: readGoalOutcome(m, series).headline.toLowerCase(),
          tone,
        })
      }
    })

    // Place each label in the first spot around its mark that stays inside the plot and clear of
    // the other marks and labels: below right (the forecast climbs away above it), then above.
    const hits = (p: Box, q: Box) =>
      p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3]
    wanted.forEach((w) => {
      const wide = Math.max(w.name.length * 7.1, (w.rest.length + w.verdict.length) * 6.3) + 4
      const spots: Box[] = [
        [w.at + 12, w.ly + 7, wide, 34],
        [w.at + 5 - wide, w.ly - 46, wide, 34],
        [w.at + 12, w.ly - 46, wide, 34],
        [w.at - 12 - wide, w.ly + 7, wide, 34],
      ]
      const fits = (b: Box) => b[0] >= L + 2 && b[0] + b[2] <= R + 2 && b[1] >= TOP + 4 && b[1] + b[3] <= B
      const clear = spots.find((b) => fits(b) && !obstacles.some((o) => hits(b, o)))
      if (!clear && wanted.length > 2) {
        // A crowded chart: no room for this goal's words, so it gets just its number, which its card
        // above the chart carries too. Pointing at the chart still gives the detail.
        const at = series.goals.findIndex((m) => m.id === w.id)
        const cy = w.ly - 17 >= TOP + 8 ? w.ly - 17 : w.ly + 17
        obstacles.push([w.at - 8, cy - 8, 16, 16])
        marks.push(
          <circle
            key={`goal-n-bg-${w.id}`}
            cx={w.at}
            cy={cy}
            r={7.5}
            fill={series.goals[at]?.color ?? INK}
            stroke="#fff"
            strokeWidth={1.5}
          />,
          <text
            key={`goal-n-${w.id}`}
            x={w.at}
            y={cy + 3.5}
            textAnchor="middle"
            fontSize={10}
            fontWeight={700}
            fill="#fff"
          >
            {at + 1}
          </text>,
        )
        return
      }
      // Nothing clear: keep it below the mark and inside the plot, which at least stays readable.
      const box =
        clear ?? spots.find(fits) ?? ([Math.max(L + 2, Math.min(w.at + 12, R - wide)), w.ly + 7, wide, 34] as Box)
      obstacles.push(box)
      labelSpots.push([box[0], box[1] + 12])
      marks.push(
        <text key={`goal-name-${w.id}`} x={box[0]} y={box[1] + 12} fontSize={12} fontWeight={650} fill={INK} {...halo}>
          {w.name}
        </text>,
        <text key={`goal-when-${w.id}`} x={box[0]} y={box[1] + 27} fontSize={11.5} fill={MUTED} {...halo}>
          {w.rest}
          <tspan fill={w.tone} fontWeight={650}>
            {w.verdict}
          </tspan>
        </text>,
      )
    })

    if (need.length > 1) {
      // Between goals the line climbs with the team's working time, like the forecast does: steeper when more
      // people are in, flat when nobody is. So the gap between it and the forecast is how far off the pace is.
      const pts: [number, number][] = [[x(need[0][0]), y(need[0][1])]]
      for (let k = 1; k < need.length; k++) {
        const [i0, v0] = need[k - 1],
          [i1, v1] = need[k]
        const whole = effortBetween(series, i0, i1)
        for (let i = i0 + 1; i <= i1; i++) {
          const share = whole > 0 ? effortBetween(series, i0, i) / whole : (i - i0) / (i1 - i0)
          pts.push([x(i), y(v0 + (v1 - v0) * share)])
        }
      }
      els.push(<path key="need" d={path(pts)} fill="none" stroke={GUIDE} strokeWidth={1.25} strokeDasharray="4 4" />)
    }

    // Shipped so far.
    const shippedPath = path(series.pace.slice(0, T + 1).map((v, i) => [x(i), y(v ?? 0)] as [number, number]))
    els.push(
      <path key="shipped-halo" d={shippedPath} fill="none" stroke="#fff" strokeWidth={5} strokeLinejoin="round" />,
    )
    els.push(
      <path
        key="shipped"
        d={shippedPath}
        fill="none"
        stroke={INK}
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />,
    )

    // Forecast, coloured by outcome; fainter once it's past the target date.
    if (!g.complete && !g.noForecast && g.goal > 0 && T < last) {
      const end = g.cross ?? last
      const pts: [number, number][] = [[tx, ty]]
      for (let i = T + 1; i < end; i++) pts.push([x(i), y(series.pace[i] ?? 0)])
      pts.push(g.cross !== null ? [x(g.cross), y(g.finish)] : [x(last), y(series.pace[last] ?? 0)])
      // Each stretch takes the colour of the goal it leads to: green up to a goal that lands in time, red to one that doesn't.
      const cuts = series.goals
        .slice(0, -1)
        .filter((m) => !m.complete && m.cross !== null && m.cross < end && (m.level[T] ?? 0) > 0)
        .map((m) => ({
          at: x(m.cross as number),
          y: y(m.level[T] ?? 0),
          color: toneOf(m),
        }))
        .sort((p, q) => p.at - q.at)
      let rest = pts
      const stretches: { pts: [number, number][]; color: string }[] = []
      for (const cut of cuts) {
        const head = rest.filter(([px]) => px < cut.at)
        stretches.push({ pts: [...head, [cut.at, cut.y]], color: cut.color })
        rest = [[cut.at, cut.y], ...rest.filter(([px]) => px >= cut.at)]
      }
      stretches.push({ pts: rest, color: outcome })
      stretches.forEach(({ pts: seg, color }, si) => {
        const before = seg.filter(([px]) => px <= gx + 0.5)
        const after = seg.filter(([px]) => px >= gx - 0.5)
        if (before.length > 1) {
          els.push(
            <path
              key={`fc${si}`}
              d={path(before)}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeDasharray="7 5"
              strokeLinecap="round"
            />,
          )
        }
        if (after.length > 1) {
          els.push(
            <path
              key={`fc-late${si}`}
              d={path(after)}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeOpacity={0.5}
              strokeDasharray="7 5"
              strokeLinecap="round"
            />,
          )
        }
      })
    }

    // Today's dot and what has shipped.
    els.push(<circle key="today-dot" cx={tx} cy={ty} r={5} fill={INK} stroke="#fff" strokeWidth={2} />)
    // Near the axis there's no clear spot for the label (the forecast and pace lines fan out above), so leave it to the strip.
    // A goal landing right beside today puts its label in the same spot, and that one matters more.
    const goalLabelHere = labelSpots.some(([lx, ly]) => lx >= tx - 20 && lx - tx < 150 && Math.abs(ly - (ty + 20)) < 40)
    if (!g.complete && !goalLabelHere && ty + 20 <= B - 4) {
      const roomRight = R - tx > 120
      els.push(
        <text
          key="shipped-label"
          x={roomRight ? tx + 12 : tx - 12}
          y={ty + 20}
          textAnchor={roomRight ? 'start' : 'end'}
          fontSize={12}
          fill={INK}
          {...halo}
        >
          <tspan fontWeight={600}>{pts(g.shippedNow)}</tspan> shipped
        </text>,
      )
    }

    els.push(...marks)

    // X axis: plain ticks, plus the two dates that matter (the day shown, and the target flag).
    const stepX = Math.max(1, Math.ceil(72 / ((R - L) / Math.max(last, 1))))
    for (let i = 0; i <= last; i += stepX) {
      // The first label is left-aligned, so it reaches further right than the centred ones.
      if ([T, ...series.goals.map((m) => m.dueIdx)].some((s) => Math.abs(x(s) - x(i)) < (i === 0 ? 124 : 64))) continue
      // The first label carries the month and is left-aligned, so it needs more room.
      if (i > 0 && x(i) - x(0) < 96) continue
      els.push(<line key={`xt${i}`} x1={x(i)} y1={B} x2={x(i)} y2={B + 4} stroke={FAINT} />)
      els.push(
        <text key={`xl${i}`} x={x(i)} y={B + 19} textAnchor={i === 0 ? 'start' : 'middle'} fontSize={11} fill={MUTED}>
          {labels[i]}
        </text>,
      )
    }
    // Who's in: one column per day, as tall as the share of the team working. A gap is a day nobody is in.
    if (hasTeam) {
      const full = Math.max(...series.capacity, 1e-9)
      const top = B + 56,
        tall = 14
      els.push(
        <text key="teamL" x={L - 10} y={top + tall - 2} textAnchor="end" fontSize={11} fill={MUTED}>
          Team
        </text>,
      )
      els.push(<line key="teamB" x1={L} y1={top + tall + 0.5} x2={R} y2={top + tall + 0.5} stroke={GRID} />)
      // Each column is centred on its day's tick; the first and last are cut at the plot's edges.
      const half = (x(1) - x(0)) / 2
      for (let i = 0; i <= last; i++) {
        const c = series.capacity[i] ?? 0
        if (c <= 0) continue
        const h = Math.max(2, (c / full) * tall)
        const x0 = Math.max(L, x(i) - half + 1),
          x1 = Math.min(R, x(i) + half - 1)
        els.push(
          <rect
            key={`team${i}`}
            x={x0}
            y={top + tall - h}
            width={Math.max(1, x1 - x0)}
            height={h}
            rx={1.5}
            fill={INK}
            fillOpacity={i <= T ? 0.55 : 0.28}
          />,
        )
      }
    }
    const isToday = days[T] === toISO(new Date())
    if (Math.abs(tx - gx) >= 76) {
      els.push(<line key="xtT" x1={tx} y1={B} x2={tx} y2={B + 6} stroke={INK} strokeWidth={1.5} />)
      els.push(
        <text key="xlT" x={tx} y={B + 19} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={INK}>
          {fmtDay(days[T], DAY_FMT)}
        </text>,
      )
      els.push(
        <text key="xlT2" x={tx} y={B + 33} textAnchor="middle" fontSize={11} fill={MUTED}>
          {isToday ? 'today' : 'day shown'}
        </text>,
      )
    }
    // A flag on each goal's date; the date is written out where there's room for it.
    const todayLabelled = Math.abs(tx - gx) >= 76
    let lastLabelX = todayLabelled ? tx : -Infinity
    const flagged: number[] = []
    const dated: { m: (typeof series.goals)[number]; lx: number }[] = []
    ;[...series.goals]
      .sort((p, q) => p.dueIdx - q.dueIdx)
      .forEach((m) => {
        if ((m.level[T] ?? 0) <= 0 || flagged.includes(m.dueIdx)) return
        flagged.push(m.dueIdx)
        const fx = x(m.dueIdx)
        const ink = several ? m.color : INK
        els.push(
          <path
            key={`flag-${m.id}`}
            d={`M${fx} ${B + 8}V${B - 9}h9l-2.6 3.400 2.6 3.400h-9`}
            fill={ink}
            stroke={ink}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />,
        )
        const lx = Math.min(fx, R - 30)
        if (Math.abs(lx - lastLabelX) < 84) return
        lastLabelX = lx
        dated.push({ m, lx })
      })
    // The goal's name goes under its date only as far as it fits before the next label along the axis.
    const labelXs = [...(todayLabelled ? [tx] : []), ...dated.map((d) => d.lx)]
    dated.forEach(({ m, lx }) => {
      const sharing = series.goals.filter((o) => o.dueIdx === m.dueIdx).length > 1
      const room = Math.min(...labelXs.filter((o) => o !== lx).map((o) => Math.abs(o - lx)), Infinity) - 10
      // About 6px a character at this size; the other label gets half of the gap too.
      const fits = Math.min(18, Math.floor((room - 22) / 6))
      const name = m.label.length > fits ? `${m.label.slice(0, Math.max(0, fits - 1)).trimEnd()}…` : m.label
      const note = !several ? 'target date' : sharing || fits < 6 ? 'due' : `${name} due`
      els.push(
        <text key={`xlG-${m.id}`} x={lx} y={B + 19} textAnchor="middle" fontSize={11.5} fontWeight={600} fill={INK}>
          {fmtDay(m.dueDate, DAY_FMT)}
        </text>,
      )
      els.push(
        <text key={`xlG2-${m.id}`} x={lx} y={B + 33} textAnchor="middle" fontSize={11} fill={MUTED}>
          {note}
        </text>,
      )
    })

    // Hover crosshair.
    if (hover !== null)
      els.push(<line key="hover" x1={x(hover)} y1={TOP} x2={x(hover)} y2={B} stroke={INK} strokeOpacity={0.35} />)
  }

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    if (px < L - 6 || px > R + 6) {
      setHover(null)
      return
    }
    setHover(Math.max(0, Math.min(last, Math.round(((px - L) / (R - L)) * last))))
  }

  const tip =
    hover === null
      ? null
      : (() => {
          // Lines get a line sample (same colour, weight and dash as on the chart); bands get a square.
          const rows: {
            label: string
            value: string
            color: string
            strong?: boolean
            line?: { width: number; dash?: string }
          }[] = []
          const paceAt = series.pace[hover]
          if (hover <= T) {
            rows.push({ label: 'Shipped', value: pts(paceAt ?? 0), color: INK, strong: true, line: { width: 2.5 } })
            ;[...BANDS].reverse().forEach(({ key, label }) => {
              const v = bands[key][hover] ?? 0
              if (v > 0 && key !== 'done' && key !== 'staging')
                rows.push({ label, value: pts(v), color: series.bucketColors[key] })
            })
          } else if (!g.noForecast && !g.complete && paceAt != null) {
            rows.push({
              label: 'Forecast',
              value: pts(Math.min(paceAt, g.finish)),
              color: outcome,
              strong: true,
              line: { width: 2.5, dash: '5 3' },
            })
          }
          ;[...series.goals].reverse().forEach((m) => {
            const v = m.level[hover]
            if (v != null && v > 0)
              rows.push({
                label: series.goals.length > 1 ? `${m.label} done at` : 'Goal',
                value: pts(v),
                color: series.goals.length > 1 ? m.color : MUTED,
                line: { width: 1.5 },
              })
          })
          if (hasTeam && hover > 0) {
            const c = series.capacity[hover] ?? 0
            rows.push({
              label: 'Team in',
              value: c > 0 ? `${fmtNum(c)} person-day${c === 1 ? '' : 's'}` : 'nobody',
              color: MUTED,
            })
          }
          const left = x(hover)
          const flip = left > (L + R) / 2
          return (
            <div
              className="pointer-events-none absolute top-[34px] z-5 min-w-40 rounded-sm border border-border-strong bg-surface px-3 py-2.5 text-xs text-text shadow-md"
              style={flip ? { right: width - left + 12 } : { left: left + 12 }}
            >
              <div className="mb-1.5 font-semibold">{fmtDay(days[hover], DAY_FMT)}</div>
              {rows.map((r) => (
                <div key={r.label} className="flex items-center gap-2 leading-[1.7] whitespace-nowrap">
                  {r.line ? (
                    <svg className="shrink-0" width="18" height="8" aria-hidden="true">
                      <line
                        x1="1"
                        y1="4"
                        x2="17"
                        y2="4"
                        stroke={r.color}
                        strokeWidth={r.line.width}
                        strokeDasharray={r.line.dash}
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <i
                      className="mx-[4.5px] size-[9px] shrink-0 rounded-[2px] opacity-70"
                      style={{ background: r.color }}
                    />
                  )}
                  <span className="flex-1 text-soft">{r.label}</span>
                  <b className={cx('ml-3 tabular-nums', r.strong ? 'font-semibold' : 'font-medium')}>{r.value}</b>
                </div>
              ))}
            </div>
          )
        })()

  const showForecastKey = !g.complete && !g.noForecast && g.goal > 0 && T < last

  return (
    <div className="flex flex-col">
      {/* The key lines up with the plot's left edge (the y-axis labels take the first 44px). */}
      <div className="flex pl-11">
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted" aria-label="Chart key">
          <li className={KEY_ITEM}>
            <svg width="22" height="8" aria-hidden="true">
              <line x1="1" y1="4" x2="21" y2="4" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
            </svg>
            Shipped
          </li>
          {showForecastKey && (
            <li className={KEY_ITEM}>
              <svg width="24" height="8" aria-hidden="true">
                <line
                  x1="1"
                  y1="4"
                  x2="23"
                  y2="4"
                  stroke={outcome}
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />
              </svg>
              Forecast{g.forecastPerDay !== null ? ` · ${fmtNum(g.forecastPerDay)}${rateUnit}` : ''}
            </li>
          )}
          {needNext !== null && (
            <li className={KEY_ITEM}>
              <svg width="22" height="8" aria-hidden="true">
                <line x1="1" y1="4" x2="21" y2="4" stroke={GUIDE} strokeWidth="1.25" strokeDasharray="4 4" />
              </svg>
              Pace needed · {fmtNum(needNext)}
              {rateUnit}
              {series.goals.length > 1 && needGoal ? ` to ${needGoal.label}` : ''}
            </li>
          )}
        </ul>
      </div>

      <div className="mt-1 flex gap-6">
        {/* The chart's text is drawn in the page's font, with figures that line up. */}
        <div
          className="relative min-w-0 flex-1 [&_svg_text]:[font-family:inherit] [&_svg_text]:tabular-nums"
          ref={plotRef}
        >
          <svg
            width={width}
            height={H}
            viewBox={`0 0 ${Math.max(width, 1)} ${H}`}
            role="img"
            aria-label={`${g.title}. ${g.detail}`}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
          >
            {els}
          </svg>
          {tip}
        </div>
      </div>

      <ul
        className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted"
        aria-label="Points by status on the day shown"
      >
        {[...BANDS]
          .reverse()
          .filter(({ key }) => bands[key].some((v) => v > 0))
          .map(({ key, label }) => (
            <li key={key} className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <i
                className="size-[9px] shrink-0 rounded-[2px] opacity-60"
                style={{ background: series.bucketColors[key] }}
              />
              {label} <b className="font-semibold text-text tabular-nums">{fmtNum(bands[key][T] ?? 0)}</b>
            </li>
          ))}
      </ul>
    </div>
  )
}
