import { useId } from 'react'
import type { DailyStat } from '../lib/analytics'

export function WeeklyBars({ days }: { days: DailyStat[] }) {
  const max = Math.max(1, ...days.map((d) => d.total))
  return (
    <div className="weekly-chart" role="img" aria-label="近 7 天每日练习题数与答对情况">
      {days.map((day) => {
        const totalHeight = (day.total / max) * 100
        const correctShare = day.total > 0 ? (day.correct / day.total) * 100 : 0
        return (
          <div className="weekly-col" key={day.date} title={`${day.label}：练习 ${day.total} 题，一次答对 ${day.correct} 题`}>
            <span className="weekly-count">{day.total > 0 ? day.total : ''}</span>
            <div className="weekly-track">
              {day.total > 0 ? (
                <div className={`weekly-bar ${day.isToday ? 'is-today' : ''}`} style={{ height: `${Math.max(totalHeight, 10)}%` }}>
                  <span className="weekly-seg wrong" style={{ height: `${100 - correctShare}%` }} />
                  <span className="weekly-seg correct" style={{ height: `${correctShare}%` }} />
                </div>
              ) : (
                <span className="weekly-zero" />
              )}
            </div>
            <span className={`weekly-label ${day.isToday ? 'is-today' : ''}`}>{day.isToday ? '今天' : day.weekday.replace('周', '')}</span>
          </div>
        )
      })}
    </div>
  )
}

interface TrendPoint {
  label: string
  value: number | null
  hint?: string
}

export function TrendChart({
  points,
  height = 200,
  color = 'var(--forest)',
  showValues = true,
}: {
  points: TrendPoint[]
  height?: number
  color?: string
  showValues?: boolean
}) {
  const gradientId = `trend-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const W = 520
  const H = 200
  const pad = { top: 20, right: 18, bottom: 32, left: 38 }
  const innerW = W - pad.left - pad.right
  const innerH = H - pad.top - pad.bottom
  const n = points.length
  const xOf = (index: number) => (n <= 1 ? pad.left + innerW / 2 : pad.left + (index / (n - 1)) * innerW)
  const yOf = (value: number) => pad.top + (1 - value / 100) * innerH

  const segments: { index: number; value: number }[][] = []
  let current: { index: number; value: number }[] = []
  points.forEach((point, index) => {
    if (point.value !== null) {
      current.push({ index, value: point.value })
    } else if (current.length) {
      segments.push(current)
      current = []
    }
  })
  if (current.length) segments.push(current)

  const validCount = points.filter((p) => p.value !== null).length
  const labelStep = n > 10 ? 2 : 1

  return (
    <div className="trend-chart" style={{ minHeight: height }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="掌握度变化趋势图">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={W - pad.right} y1={yOf(tick)} y2={yOf(tick)} stroke="var(--line-soft)" strokeWidth="1" strokeDasharray={tick === 0 ? '0' : '3 5'} />
            <text x={pad.left - 8} y={yOf(tick) + 4} textAnchor="end" className="chart-axis-text">
              {tick}
            </text>
          </g>
        ))}
        {segments.map((segment, segIndex) => {
          if (segment.length === 1) return null
          const linePath = segment.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(p.index).toFixed(1)} ${yOf(p.value).toFixed(1)}`).join(' ')
          const first = segment[0]
          const last = segment[segment.length - 1]
          const areaPath = `${linePath} L ${xOf(last.index).toFixed(1)} ${yOf(0).toFixed(1)} L ${xOf(first.index).toFixed(1)} ${yOf(0).toFixed(1)} Z`
          return (
            <g key={segIndex}>
              <path d={areaPath} fill={`url(#${gradientId})`} />
              <path d={linePath} fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          )
        })}
        {points.map((point, index) => {
          if (point.value === null) return null
          const x = xOf(index)
          const y = yOf(point.value)
          const dense = n > 8
          return (
            <g key={index}>
              <circle cx={x} cy={y} r="4.6" fill="var(--card)" stroke={color} strokeWidth="2.4" />
              {showValues && !dense && (
                <text x={x} y={y - 10} textAnchor="middle" className="chart-value-text">
                  {point.value}%
                </text>
              )}
              {showValues && dense && index === n - 1 && (
                <text x={x} y={y - 10} textAnchor="end" className="chart-value-text">
                  {point.value}%
                </text>
              )}
            </g>
          )
        })}
        {points.map((point, index) => {
          if (index % labelStep !== 0 && index !== n - 1) return null
          return (
            <text key={index} x={xOf(index)} y={H - 9} textAnchor="middle" className="chart-axis-text">
              {point.label}
            </text>
          )
        })}
        {validCount === 0 && (
          <text x={W / 2} y={H / 2} textAnchor="middle" className="chart-empty-text">
            完成练习后，这里会出现你的进步曲线
          </text>
        )}
      </svg>
    </div>
  )
}

export function Sparkline({ values, color = 'var(--forest)', width = 92, height = 30 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <line x1="2" y1={height - 4} x2={width - 2} y2={height - 4} stroke="var(--line)" strokeWidth="1.5" strokeDasharray="3 4" />
      </svg>
    )
  }
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pad = 4
  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (width - pad * 2)
    const y = pad + (1 - (v - min) / span) * (height - pad * 2)
    return [x, y] as const
  })
  const path = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2.8" fill={color} />
    </svg>
  )
}
