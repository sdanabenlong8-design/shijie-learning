import { useState } from 'react'
import { Clock3, Play, SlidersHorizontal, Sparkles } from 'lucide-react'
import type { Difficulty, PracticeConfig, SubjectId } from '../types'
import { SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { buildCustomQuizConfig } from '../lib/practice'
import { useApp } from '../state/AppContext'
import { Modal } from './ui'

interface CustomQuizModalProps {
  onClose: () => void
  onStart: (config: PracticeConfig) => void
  initialSubject?: 'all' | SubjectId
}

const COUNT_OPTIONS = [5, 10, 15, 20]
const DIFFICULTY_OPTIONS: { value: 0 | Difficulty; label: string; desc: string }[] = [
  { value: 0, label: '综合难度', desc: '基础与提高混合' },
  { value: 1, label: '基础巩固', desc: '概念与直接套用' },
  { value: 2, label: '进阶提升', desc: '常见综合题型' },
  { value: 3, label: '压轴挑战', desc: '变式与高阶综合' },
]
const TIME_OPTIONS = [
  { value: 0, label: '不限时' },
  { value: 5, label: '5 分钟' },
  { value: 10, label: '10 分钟' },
  { value: 15, label: '15 分钟' },
  { value: 20, label: '20 分钟' },
  { value: 30, label: '30 分钟' },
]

export default function CustomQuizModal({
  onClose,
  onStart,
  initialSubject = 'all',
}: CustomQuizModalProps) {
  const { data, notify } = useApp()
  const [subject, setSubject] = useState<'all' | SubjectId>(initialSubject)
  const [count, setCount] = useState<number>(10)
  const [difficulty, setDifficulty] = useState<0 | Difficulty>(0)
  const [timeLimitMin, setTimeLimitMin] = useState<number>(15)

  const handleStart = () => {
    const config = buildCustomQuizConfig(data, { subject, count, difficulty, timeLimitMin })
    if (!config.questions?.length) {
      notify('当前条件下暂时没有可用题目，换个学科或难度试试。', 'error')
      return
    }
    onStart(config)
    onClose()
  }

  const paceText =
    timeLimitMin > 0
      ? `约 ${(timeLimitMin / count).toFixed(1)} 分钟 / 题，到时自动交卷`
      : '自由作答节奏，完成后记录总用时'

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="限时小测 · 自主组卷"
      subtitle="自由选择学科、题量、难度和倒计时，一键生成一份随堂小测。"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={handleStart}>
            <Play size={16} fill="currentColor" /> 生成并开始（{count} 题）
          </button>
        </>
      }
    >
      <div className="quiz-modal-body">
        <div className="quiz-field">
          <label className="quiz-label">
            <SlidersHorizontal size={14} /> 考察学科
          </label>
          <div className="filter-pills" role="group" aria-label="选择学科">
            <button
              type="button"
              className={`filter-pill ${subject === 'all' ? 'is-active' : ''}`}
              onClick={() => setSubject('all')}
            >
              六科综合
            </button>
            {SUBJECT_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={`filter-pill subject-pill ${subject === id ? 'is-active' : ''}`}
                style={{ ['--subject-color' as string]: SUBJECTS[id].color, ['--subject-soft' as string]: SUBJECTS[id].soft }}
                onClick={() => setSubject(id)}
              >
                <span className="pill-dot" />
                {SUBJECTS[id].name}
              </button>
            ))}
          </div>
        </div>

        <div className="quiz-field">
          <label className="quiz-label">题量</label>
          <div className="quiz-seg-grid cols-4" role="group" aria-label="选择题量">
            {COUNT_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`quiz-seg-btn ${count === n ? 'is-active' : ''}`}
                onClick={() => setCount(n)}
              >
                <strong>{n}</strong>
                <span>道题</span>
              </button>
            ))}
          </div>
        </div>

        <div className="quiz-field">
          <label className="quiz-label">难度倾向</label>
          <div className="quiz-seg-grid cols-2" role="group" aria-label="选择难度">
            {DIFFICULTY_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`quiz-seg-btn align-left ${difficulty === opt.value ? 'is-active' : ''}`}
                onClick={() => setDifficulty(opt.value)}
              >
                <strong>{opt.label}</strong>
                <span>{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="quiz-field">
          <label className="quiz-label">
            <Clock3 size={14} /> 倒计时限制
          </label>
          <div className="quiz-chip-row" role="group" aria-label="选择限时">
            {TIME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`quiz-time-chip ${timeLimitMin === opt.value ? 'is-active' : ''}`}
                onClick={() => setTimeLimitMin(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="quiz-summary-bar">
          <Sparkles size={15} />
          <span>
            已选：<strong>{subject === 'all' ? '六科综合' : `高中${SUBJECTS[subject].name}`}</strong> · {count} 题 ·{' '}
            {DIFFICULTY_OPTIONS.find((d) => d.value === difficulty)?.label} ·{' '}
            {timeLimitMin > 0 ? `限时 ${timeLimitMin} 分钟` : '不限时'}
            <small>{paceText}</small>
          </span>
        </div>
      </div>
    </Modal>
  )
}
