import type { AppState, Stage, SubjectId } from '../types'
import { REGION, SUBJECTS, SUBJECT_ORDER, stageLabel } from '../data/subjects'
import { getKp } from '../data/curriculum'
import { getDueWrongs } from './analytics'
import { formatDate } from './utils'

const DAY = 24 * 60 * 60 * 1000

export interface WeeklyKpItem {
  kpId: string
  name: string
  subject: SubjectId
  attempts: number
  accuracy: number
}

export interface WeeklySubjectItem {
  subject: SubjectId
  attempts: number
  accuracy: number
}

export interface WeeklyReport {
  from: number
  to: number
  days: number
  /** 本周首次作答的题数 */
  attempts: number
  correct: number
  /** 一次答对率（0–100），无数据时为 null */
  accuracy: number | null
  /** 含重试在内的作答次数 */
  totalAttempts: number
  sessions: number
  durationMin: number
  activeDays: number
  prevAttempts: number
  prevAccuracy: number | null
  subjects: WeeklySubjectItem[]
  weakKps: WeeklyKpItem[]
  strongKps: WeeklyKpItem[]
  dueCount: number
  advice: string[]
}

export function computeWeeklyReport(data: AppState, now = Date.now()): WeeklyReport {
  const from = now - 7 * DAY
  const prevFrom = from - 7 * DAY
  const attempts = data.attempts
  const inRange = attempts.filter((a) => a.timestamp >= from && a.timestamp <= now)
  const prevRange = attempts.filter((a) => a.timestamp >= prevFrom && a.timestamp < from)
  const firsts = inRange.filter((a) => a.firstTry)
  const prevFirsts = prevRange.filter((a) => a.firstTry)
  const correct = firsts.filter((a) => a.correct).length
  const prevCorrect = prevFirsts.filter((a) => a.correct).length
  const sessions = data.sessions.filter((s) => s.createdAt >= from && s.createdAt <= now)
  const durationSec = firsts.reduce((sum, a) => sum + (a.durationSec || 0), 0)
  const activeDays = new Set(firsts.map((a) => new Date(a.timestamp).toDateString())).size

  const bySubject = new Map<SubjectId, { total: number; correct: number }>()
  const byKp = new Map<string, { total: number; correct: number }>()
  for (const a of firsts) {
    const s = bySubject.get(a.subject) ?? { total: 0, correct: 0 }
    s.total += 1
    if (a.correct) s.correct += 1
    bySubject.set(a.subject, s)
    const k = byKp.get(a.kpId) ?? { total: 0, correct: 0 }
    k.total += 1
    if (a.correct) k.correct += 1
    byKp.set(a.kpId, k)
  }

  const subjects: WeeklySubjectItem[] = SUBJECT_ORDER.filter((id) => bySubject.has(id)).map((id) => {
    const s = bySubject.get(id) as { total: number; correct: number }
    return { subject: id, attempts: s.total, accuracy: Math.round((s.correct / s.total) * 100) }
  })

  const kpItems: WeeklyKpItem[] = Array.from(byKp.entries()).map(([kpId, value]) => {
    const kp = getKp(kpId)
    return {
      kpId,
      name: kp.name,
      subject: kp.subject,
      attempts: value.total,
      accuracy: Math.round((value.correct / value.total) * 100),
    }
  })

  const weakKps = [...kpItems]
    .filter((k) => k.attempts >= 2 && k.accuracy < 100)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempts - a.attempts)
    .slice(0, 3)
  const strongKps = [...kpItems]
    .filter((k) => k.attempts >= 1 && k.accuracy >= 80)
    .sort((a, b) => b.accuracy - a.accuracy || b.attempts - a.attempts)
    .slice(0, 3)
  const dueCount = getDueWrongs(data).length

  const accuracy = firsts.length ? Math.round((correct / firsts.length) * 100) : null
  const prevAccuracy = prevFirsts.length ? Math.round((prevCorrect / prevFirsts.length) * 100) : null

  const advice: string[] = []
  if (!firsts.length) {
    advice.push('本周还没有练习记录，先从一道错题开始：做一组同类题或错题重练都可以。')
  } else {
    if (weakKps.length) {
      advice.push(`下周优先巩固「${weakKps[0].name}」：先看专项突破里的知识锦囊和例题拆解，再练一组同类题。`)
    }
    if (accuracy != null && accuracy < 70) {
      advice.push('一次答对率还有提升空间，做题时先想清楚思路再落笔，卡住了再看提示。')
    }
    if (accuracy != null && accuracy >= 85) {
      advice.push('一次答对率很稳，可以尝试错题重练或新的考点，保持手感。')
    }
    if (strongKps.length) {
      advice.push(`「${strongKps[0].name}」本周表现不错，继续保持。`)
    }
  }
  if (dueCount > 0) advice.push(`有 ${dueCount} 道错题到期，记得按节奏复习，答对后会自动安排下一次复习时间。`)
  if (prevFirsts.length > 0 && firsts.length > prevFirsts.length) {
    advice.push(`本周比上周多练了 ${firsts.length - prevFirsts.length} 题，节奏不错。`)
  }

  return {
    from,
    to: now,
    days: 7,
    attempts: firsts.length,
    correct,
    accuracy,
    totalAttempts: inRange.length,
    sessions: sessions.length,
    durationMin: Math.round(durationSec / 60),
    activeDays,
    prevAttempts: prevFirsts.length,
    prevAccuracy,
    subjects,
    weakKps,
    strongKps,
    dueCount,
    advice,
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface WeeklyReportOptions {
  childName: string
  stage: Stage
}

/** 生成可打印的本周学习报告 HTML（A4 版式，新窗口打开后可打印或另存为 PDF） */
export function buildWeeklyReportHtml(report: WeeklyReport, options: WeeklyReportOptions): string {
  const title = `${options.childName}的本周学习报告`
  const range = `${formatDate(report.from)} — ${formatDate(report.to)}`
  const region = options.stage === 'senior' ? ` · ${REGION.label}` : ''

  const subjectRows = report.subjects.length
    ? report.subjects
        .map(
          (item) =>
            `<div class="row"><span>${escapeHtml(SUBJECTS[item.subject].name)}</span><span>${item.attempts} 题</span><strong>${item.accuracy}%</strong></div>`,
        )
        .join('')
    : '<p class="empty">本周还没有分学科的练习记录。</p>'

  const kpList = (items: WeeklyKpItem[], emptyText: string) =>
    items.length
      ? items
          .map(
            (item) =>
              `<div class="row"><span>${escapeHtml(item.name)}</span><span>${item.attempts} 题</span><strong>${item.accuracy}%</strong></div>`,
          )
          .join('')
      : `<p class="empty">${escapeHtml(emptyText)}</p>`

  const adviceItems = report.advice.map((line) => `<li>${escapeHtml(line)}</li>`).join('')

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)} · ${range}</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #f4f1ea;
    color: #1c2a24;
    font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
    font-size: 14px;
    line-height: 1.75;
  }
  .toolbar {
    position: sticky;
    top: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 18px;
    background: #234d3b;
    color: #fff;
  }
  .print-btn {
    padding: 8px 16px;
    border: none;
    border-radius: 999px;
    background: #fff;
    color: #234d3b;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
  }
  .toolbar-hint { font-size: 12px; opacity: 0.82; }
  .sheet {
    max-width: 800px;
    margin: 20px auto 40px;
    padding: 32px 36px;
    background: #fff;
    box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
  }
  .sheet-head { border-bottom: 2px solid #234d3b; padding-bottom: 14px; margin-bottom: 20px; }
  .sheet-head h1 { margin: 0 0 4px; font-size: 22px; }
  .sheet-sub { margin: 0; color: #5b6b63; font-size: 12px; }
  .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; margin-bottom: 22px; }
  .stat { padding: 12px 10px; border: 1px solid #e5e0d5; border-radius: 10px; text-align: center; }
  .stat span { display: block; color: #5b6b63; font-size: 11px; }
  .stat strong { font-size: 20px; color: #234d3b; }
  .stat strong small { font-size: 11px; font-weight: 400; color: #5b6b63; }
  .block { margin-bottom: 20px; }
  .block h2 { margin: 0 0 8px; font-size: 15px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; border-bottom: 1px dashed #e5e0d5; font-size: 13px; }
  .row span:first-child { flex: 1; }
  .row span:nth-child(2) { color: #5b6b63; }
  .row strong { min-width: 48px; text-align: right; color: #234d3b; }
  .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
  .empty { margin: 0; color: #8a948f; font-size: 12px; }
  .advice { margin: 0; padding-left: 18px; font-size: 13px; }
  .advice li { margin: 4px 0; }
  .sheet-foot { margin-top: 26px; color: #8a948f; font-size: 11px; text-align: center; }
  @page { size: A4; margin: 14mm 12mm; }
  @media print {
    body { background: #fff; font-size: 12.5px; }
    .no-print { display: none !important; }
    .sheet { max-width: none; margin: 0; padding: 0; box-shadow: none; }
  }
  @media (max-width: 640px) {
    .sheet { margin: 0; padding: 20px 16px; }
    .stats { grid-template-columns: repeat(2, 1fr); }
    .cols { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
  <div class="toolbar no-print">
    <button type="button" class="print-btn" onclick="window.print()">打印 / 另存为 PDF</button>
    <span class="toolbar-hint">可打印出来或另存为 PDF，发给家长一起看。</span>
  </div>
  <main class="sheet">
    <header class="sheet-head">
      <h1>${escapeHtml(title)}</h1>
      <p class="sheet-sub">拾阶错题本 · ${escapeHtml(stageLabel(options.stage))}${region} · ${range}</p>
    </header>

    <section class="stats">
      <div class="stat"><span>本周练习</span><strong>${report.attempts}<small> 题</small></strong></div>
      <div class="stat"><span>一次答对率</span><strong>${report.accuracy === null ? '—' : `${report.accuracy}%`}</strong></div>
      <div class="stat"><span>练习次数</span><strong>${report.sessions}<small> 次</small></strong></div>
      <div class="stat"><span>学习时长</span><strong>${report.durationMin}<small> 分钟</small></strong></div>
      <div class="stat"><span>活跃天数</span><strong>${report.activeDays}<small> 天</small></strong></div>
    </section>

    <section class="block">
      <h2>学科表现</h2>
      ${subjectRows}
    </section>

    <div class="cols">
      <section class="block">
        <h2>仍需加强</h2>
        ${kpList(report.weakKps, '本周没有明显薄弱的考点。')}
      </section>
      <section class="block">
        <h2>表现不错</h2>
        ${kpList(report.strongKps, '继续积累练习数据。')}
      </section>
    </div>

    <section class="block">
      <h2>下周建议</h2>
      <ul class="advice">${adviceItems}</ul>
    </section>

    <footer class="sheet-foot">拾阶错题本 · 把错题变成台阶</footer>
  </main>
</body>
</html>`
}

/** 在新窗口打开周报；若弹窗被拦截则改为下载 HTML 文件 */
export function openWeeklyReport(report: WeeklyReport, options: WeeklyReportOptions): boolean {
  const html = buildWeeklyReportHtml(report, options)
  const win = window.open('', '_blank')
  if (win) {
    win.document.open()
    win.document.write(html)
    win.document.close()
    win.focus()
    return true
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `拾阶周报-${formatDate(report.to)}.html`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return false
}
