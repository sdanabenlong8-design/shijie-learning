import type { WrongQuestion } from '../types'
import { STATUS_META, SUBJECTS } from '../data/subjects'
import { getKp } from '../data/curriculum'
import { formatDate } from './utils'

const TYPE_LABELS: Record<WrongQuestion['type'], string> = {
  choice: '选择题',
  fill: '填空题',
  solution: '解答题',
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const escaped = raw.replace(/"/g, '""')
  return /[",\r\n]/.test(escaped) ? `"${escaped}"` : escaped
}

export function buildWrongsCsv(wrongs: WrongQuestion[]): string {
  const headers = [
    '学科',
    '模块',
    '考点',
    '题型',
    '题目内容',
    '选项',
    '我的答案',
    '正确答案',
    '错误原因',
    '自定义标签',
    '难度',
    '掌握状态',
    '来源',
    '错因分析',
    '反思笔记',
    '录入日期',
    '下次复习',
  ]
  const rows = wrongs.map((w) => {
    const kp = getKp(w.kpId)
    const optionsText =
      w.type === 'choice' && w.options?.length
        ? w.options.map((opt, idx) => `${String.fromCharCode(65 + idx)}. ${opt}`).join(' | ')
        : ''
    return [
      SUBJECTS[w.subject]?.name ?? w.subject,
      kp.module,
      kp.name,
      TYPE_LABELS[w.type] ?? w.type,
      w.stem,
      optionsText,
      w.studentAnswer,
      w.correctAnswer,
      w.errorReasons.join('、'),
      (w.tags ?? []).join('、'),
      `${w.difficulty}星`,
      STATUS_META[w.status]?.label ?? w.status,
      w.source ?? '',
      w.analysis ?? '',
      w.reflection ?? '',
      formatDate(w.createdAt),
      w.nextReviewAt ? formatDate(w.nextReviewAt) : '',
    ]
      .map(csvCell)
      .join(',')
  })
  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows].join('\r\n')
}

export function downloadWrongsCsv(wrongs: WrongQuestion[], filename?: string): void {
  const csv = buildWrongsCsv(wrongs)
  const now = new Date()
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const name = filename || `拾阶错题台账-${stamp}.csv`
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
