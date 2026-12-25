import { useCallback, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Layers, RotateCcw, Sparkles } from 'lucide-react'
import type { SubjectId } from '../types'
import { SUBJECTS, SUBJECT_ORDER } from '../data/subjects'
import { getAllKpsInOrder } from '../data/curriculum'
import RichText from './RichText'
import { Modal, SubjectBadge } from './ui'

interface Flashcard {
  id: string
  subject: SubjectId
  kpId: string
  kpName: string
  kind: '口诀卡' | '核心卡' | '避坑卡'
  front: string
  back: string
  note?: string
}

const STORAGE_KEY = 'shijie-flashcards-v1'

function loadKnownIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const arr = raw ? (JSON.parse(raw) as string[]) : []
    return new Set(Array.isArray(arr) ? arr : [])
  } catch {
    return new Set()
  }
}

function saveKnownIds(ids: Set<string>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(ids)))
  } catch {
    // 忽略存储限制
  }
}

function buildFlashcards(): Flashcard[] {
  const cards: Flashcard[] = []
  for (const kp of getAllKpsInOrder('senior')) {
    cards.push({
      id: `tip-${kp.id}`,
      subject: kp.subject,
      kpId: kp.id,
      kpName: kp.name,
      kind: '口诀卡',
      front: `关于「${kp.name}」，还记得对应的记忆口诀或核心结论吗？`,
      back: kp.knowledge.tip,
      note: kp.summary,
    })
    if (kp.knowledge.core[0]) {
      cards.push({
        id: `core-${kp.id}`,
        subject: kp.subject,
        kpId: kp.id,
        kpName: kp.name,
        kind: '核心卡',
        front: `请复述「${kp.name}」最关键的一条核心公式或概念。`,
        back: kp.knowledge.core[0],
        note: kp.knowledge.core[1],
      })
    }
    if (kp.knowledge.pitfalls[0]) {
      cards.push({
        id: `pit-${kp.id}`,
        subject: kp.subject,
        kpId: kp.id,
        kpName: kp.name,
        kind: '避坑卡',
        front: `做「${kp.name}」的题目时，最容易掉进哪一个坑？`,
        back: kp.knowledge.pitfalls[0],
        note: kp.knowledge.tip,
      })
    }
  }
  return cards
}

export default function FlashcardModal({
  onClose,
  initialSubject = 'all',
}: {
  onClose: () => void
  initialSubject?: 'all' | SubjectId
}) {
  const allCards = useMemo(() => buildFlashcards(), [])
  const [subject, setSubject] = useState<'all' | SubjectId>(initialSubject)
  const [knownIds, setKnownIds] = useState<Set<string>>(() => loadKnownIds())
  const [queue, setQueue] = useState<Flashcard[]>([])
  const [flipped, setFlipped] = useState(false)
  const [roundDone, setRoundDone] = useState(0)
  const [roundTarget, setRoundTarget] = useState(0)

  const resetDeck = useCallback(
    (subj: 'all' | SubjectId, known: Set<string>) => {
      const pool = allCards.filter((c) => (subj === 'all' ? true : c.subject === subj))
      const unseen = pool.filter((c) => !known.has(c.id))
      const source = unseen.length >= 6 ? unseen : pool
      const next = source.slice(0, 12)
      setQueue(next)
      setFlipped(false)
      setRoundDone(0)
      setRoundTarget(next.length)
    },
    [allCards],
  )

  useEffect(() => {
    resetDeck(subject, knownIds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject])

  const current = queue[0] ?? null
  const scopedTotal = allCards.filter((c) => (subject === 'all' ? true : c.subject === subject)).length
  const scopedKnown = allCards.filter((c) => (subject === 'all' ? true : c.subject === subject) && knownIds.has(c.id)).length

  const rate = useCallback(
    (level: 'forgot' | 'fuzzy' | 'known') => {
      if (!current) return
      setFlipped(false)
      setQueue((prev) => {
        const [, ...rest] = prev
        if (level === 'forgot') {
          const insertAt = Math.min(2, rest.length)
          return [...rest.slice(0, insertAt), current, ...rest.slice(insertAt)]
        }
        if (level === 'fuzzy') {
          return [...rest, current]
        }
        return rest
      })
      if (level === 'known') {
        setRoundDone((n) => n + 1)
        setKnownIds((prev) => {
          const next = new Set(prev)
          next.add(current.id)
          saveKnownIds(next)
          return next
        })
      } else if (level === 'forgot') {
        setKnownIds((prev) => {
          if (!prev.has(current.id)) return prev
          const next = new Set(prev)
          next.delete(current.id)
          saveKnownIds(next)
          return next
        })
      }
    },
    [current],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      if (!current) return
      if (event.code === 'Space') {
        event.preventDefault()
        setFlipped((v) => !v)
      } else if (flipped && event.key === '1') {
        event.preventDefault()
        rate('forgot')
      } else if (flipped && event.key === '2') {
        event.preventDefault()
        rate('fuzzy')
      } else if (flipped && event.key === '3') {
        event.preventDefault()
        rate('known')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, flipped, rate])

  const progress = roundTarget ? Math.min(100, Math.round((roundDone / roundTarget) * 100)) : 100

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="闪卡速记"
      subtitle="利用碎片时间翻一翻口诀、核心公式和易错点；标记“忘了/模糊”会自动回炉。"
    >
      <div className="fc-wrap">
        <div className="fc-toolbar">
          <div className="filter-pills" role="group" aria-label="选择学科">
            <button type="button" className={`filter-pill ${subject === 'all' ? 'is-active' : ''}`} onClick={() => setSubject('all')}>
              全部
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
          <span className="fc-stat">
            已熟记 <b>{scopedKnown}</b> / {scopedTotal}
          </span>
        </div>

        <div className="fc-progress-row">
          <div className="progress-bar">
            <span style={{ width: `${progress}%` }} />
          </div>
          <span>{roundDone} / {roundTarget}</span>
        </div>

        {current ? (
          <>
            <button
              type="button"
              className={`fc-card ${flipped ? 'is-flipped' : ''}`}
              style={{ ['--subject-color' as string]: SUBJECTS[current.subject].color, ['--subject-soft' as string]: SUBJECTS[current.subject].soft }}
              onClick={() => setFlipped((v) => !v)}
              aria-label={flipped ? '查看正面问题' : '点击翻转查看答案'}
            >
              <div className="fc-card-inner">
                <div className="fc-face fc-front">
                  <div className="fc-face-top">
                    <SubjectBadge subject={current.subject} size="sm" />
                    <span className="fc-kind">{current.kind}</span>
                  </div>
                  <div className="fc-front-kp">{current.kpName}</div>
                  <p className="fc-front-text"><RichText text={current.front} /></p>
                  <span className="fc-flip-hint"><RotateCcw size={13} /> 点击翻转或按空格看答案</span>
                </div>
                <div className="fc-face fc-back">
                  <div className="fc-face-top">
                    <SubjectBadge subject={current.subject} size="sm" />
                    <span className="fc-kind is-answer"><Sparkles size={12} /> 记忆要点</span>
                  </div>
                  <p className="fc-back-text"><RichText text={current.back} /></p>
                  {current.note && <p className="fc-back-note"><RichText text={current.note} /></p>}
                </div>
              </div>
            </button>

            <div className="fc-actions">
              {!flipped ? (
                <button type="button" className="btn btn-primary btn-lg fc-reveal-btn" onClick={() => setFlipped(true)}>
                  显示答案 <span className="kbd">Space</span>
                </button>
              ) : (
                <div className="fc-rate-row">
                  <button type="button" className="btn fc-rate-btn is-forgot" onClick={() => rate('forgot')}>
                    <strong>忘了</strong>
                    <span>马上再来 · 1</span>
                  </button>
                  <button type="button" className="btn fc-rate-btn is-fuzzy" onClick={() => rate('fuzzy')}>
                    <strong>模糊</strong>
                    <span>稍后回炉 · 2</span>
                  </button>
                  <button type="button" className="btn fc-rate-btn is-known" onClick={() => rate('known')}>
                    <strong>熟了</strong>
                    <span>本轮通过 · 3</span>
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="fc-done">
            <div className="fc-done-icon"><CheckCircle2 size={34} /></div>
            <h3>这一组速记卡全部过关！</h3>
            <p>已熟记 {scopedKnown} / {scopedTotal} 张卡片。可以再来一组新卡片，或切换学科巩固薄弱口诀。</p>
            <div className="fc-done-actions">
              <button type="button" className="btn btn-primary" onClick={() => resetDeck(subject, knownIds)}>
                <Layers size={16} /> 再来一组
              </button>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                完成返回
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
