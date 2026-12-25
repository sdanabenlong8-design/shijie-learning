import { useMemo, useState } from 'react'
import { CalendarDays, Flame } from 'lucide-react'
import type { Attempt } from '../types'
import { startOfDay } from '../lib/utils'

interface HeatmapCalendarProps {
  attempts: Attempt[]
  weeks?: number
}

interface DayCell {
  date: Date
  key: string
  count: number
  correct: number
  level: 0 | 1 | 2 | 3 | 4
  isFuture: boolean
}

function dateKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function levelOf(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0
  if (count <= 3) return 1
  if (count <= 7) return 2
  if (count <= 14) return 3
  return 4
}

export default function HeatmapCalendar({ attempts, weeks = 12 }: HeatmapCalendarProps) {
  const [selected, setSelected] = useState<DayCell | null>(null)

  const { columns, monthLabels, activeDays, longestStreak, totalInRange } = useMemo(() => {
    const counts = new Map<string, { total: number; correct: number }>()
    for (const a of attempts) {
      if (!a.firstTry) continue
      const key = dateKey(a.timestamp)
      const prev = counts.get(key) ?? { total: 0, correct: 0 }
      counts.set(key, {
        total: prev.total + 1,
        correct: prev.correct + (a.correct ? 1 : 0),
      })
    }

    const todayStart = startOfDay(Date.now())
    const todayDow = new Date(todayStart).getDay() // 0=Sun..6=Sat
    const mondayOffset = todayDow === 0 ? 6 : todayDow - 1
    const thisMonday = todayStart - mondayOffset * 86400000
    const startMs = thisMonday - (weeks - 1) * 7 * 86400000

    const cols: DayCell[][] = []
    const labels: { col: number; label: string }[] = []
    let lastMonth = -1
    let active = 0
    let total = 0
    let curStreak = 0
    let bestStreak = 0

    for (let w = 0; w < weeks; w += 1) {
      const col: DayCell[] = []
      for (let d = 0; d < 7; d += 1) {
        const ts = startMs + (w * 7 + d) * 86400000
        const date = new Date(ts)
        const key = dateKey(ts)
        const isFuture = ts > todayStart
        const stat = counts.get(key)
        const count = stat?.total ?? 0
        const correct = stat?.correct ?? 0
        if (!isFuture) {
          total += count
          if (count > 0) {
            active += 1
            curStreak += 1
            if (curStreak > bestStreak) bestStreak = curStreak
          } else {
            curStreak = 0
          }
        }
        col.push({
          date,
          key,
          count,
          correct,
          level: isFuture ? 0 : levelOf(count),
          isFuture,
        })
      }
      const firstMonth = col[0].date.getMonth()
      if (firstMonth !== lastMonth) {
        labels.push({ col: w, label: `${firstMonth + 1}月` })
        lastMonth = firstMonth
      }
      cols.push(col)
    }

    return {
      columns: cols,
      monthLabels: labels,
      activeDays: active,
      longestStreak: bestStreak,
      totalInRange: total,
    }
  }, [attempts, weeks])

  const formatCellDate = (date: Date) =>
    `${date.getMonth() + 1}月${date.getDate()}日 周${['日', '一', '二', '三', '四', '五', '六'][date.getDay()]}`

  return (
    <section className="card heatmap-card">
      <div className="section-head">
        <div>
          <span className="eyebrow">学习热力日历</span>
          <h2>近 {weeks} 周练题节奏</h2>
        </div>
        <span className="soft-chip">
          <CalendarDays size={13} /> 活跃 {activeDays} 天
        </span>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap-board" role="grid" aria-label={`近 ${weeks} 周练习热力图`}>
          <div className="heatmap-weekdays" aria-hidden="true">
            <span>一</span>
            <span />
            <span>三</span>
            <span />
            <span>五</span>
            <span />
            <span>日</span>
          </div>
          <div className="heatmap-grid-wrap">
            <div className="heatmap-months" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(16px, 1fr))` }} aria-hidden="true">
              {Array.from({ length: weeks }, (_, colIdx) => {
                const hit = monthLabels.find((m) => m.col === colIdx)
                return <span key={colIdx}>{hit ? hit.label : ''}</span>
              })}
            </div>
            <div className="heatmap-grid" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(16px, 1fr))` }}>
              {columns.map((col, wIdx) => (
                <div className="heatmap-col" key={wIdx}>
                  {col.map((cell) => {
                    const isSelected = selected?.key === cell.key
                    const acc = cell.count ? Math.round((cell.correct / cell.count) * 100) : null
                    const tip = cell.isFuture
                      ? `${formatCellDate(cell.date)}（未到）`
                      : cell.count > 0
                        ? `${formatCellDate(cell.date)} · 练习 ${cell.count} 题 · 一次答对率 ${acc}%`
                        : `${formatCellDate(cell.date)} · 当天暂无练习`
                    return (
                      <button
                        key={cell.key}
                        type="button"
                        disabled={cell.isFuture}
                        className={`heatmap-cell lv-${cell.level} ${cell.isFuture ? 'is-future' : ''} ${isSelected ? 'is-selected' : ''}`}
                        title={tip}
                        aria-label={tip}
                        onMouseEnter={() => !cell.isFuture && setSelected(cell)}
                        onFocus={() => !cell.isFuture && setSelected(cell)}
                        onClick={() => !cell.isFuture && setSelected(cell)}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="heatmap-foot">
        <div className="heatmap-detail" role="status">
          {selected ? (
            selected.count > 0 ? (
              <span>
                <strong>{formatCellDate(selected.date)}</strong>：练习 <b>{selected.count}</b> 题，一次答对{' '}
                <b>{selected.correct}</b> 题（{Math.round((selected.correct / selected.count) * 100)}%）
              </span>
            ) : (
              <span>
                <strong>{formatCellDate(selected.date)}</strong>：当天休息，没有练习记录
              </span>
            )
          ) : (
            <span>悬停或点击方格查看当天练题明细</span>
          )}
        </div>
        <div className="heatmap-legend" aria-hidden="true">
          <span>少</span>
          <i className="heatmap-cell lv-0" />
          <i className="heatmap-cell lv-1" />
          <i className="heatmap-cell lv-2" />
          <i className="heatmap-cell lv-3" />
          <i className="heatmap-cell lv-4" />
          <span>多</span>
        </div>
      </div>

      <div className="heatmap-summary">
        <div><span>近 {weeks} 周累计</span><strong>{totalInRange} 道</strong></div>
        <div><span>有练题天数</span><strong>{activeDays} 天</strong></div>
        <div><span><Flame size={13} /> 最长连续</span><strong>{longestStreak} 天</strong></div>
      </div>
    </section>
  )
}
