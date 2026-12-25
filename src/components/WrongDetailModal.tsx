import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Lightbulb,
  NotebookPen,
  PencilLine,
  Plus,
  RefreshCw,
  Tag,
  Target,
  Trash2,
  X,
} from 'lucide-react'
import type { WrongQuestion } from '../types'
import { ERROR_REASON_ADVICE, STATUS_META, SUBJECTS } from '../data/subjects'
import { getKp, getKpLabel } from '../data/curriculum'
import { recommendedCount } from '../lib/generator'
import { formatDateTime, relativeDate, dayOffset } from '../lib/utils'
import { useApp } from '../state/AppContext'
import { Modal, ReasonChip, Stars, StatusBadge, SubjectBadge } from './ui'

interface WrongDetailModalProps {
  wrong: WrongQuestion
  onClose: () => void
  onEdit: (wrong: WrongQuestion) => void
  onStartSimilar: (wrong: WrongQuestion) => void
  onStartLesson: (kpId: string) => void
  onOpenInsights: (wrong: WrongQuestion) => void
}

export default function WrongDetailModal({
  wrong,
  onClose,
  onEdit,
  onStartSimilar,
  onStartLesson,
  onOpenInsights,
}: WrongDetailModalProps) {
  const { updateWrong, deleteWrong, notify } = useApp()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [reflectionDraft, setReflectionDraft] = useState(wrong.reflection ?? '')
  const [editingReflection, setEditingReflection] = useState(false)
  const [tagDraft, setTagDraft] = useState('')

  useEffect(() => {
    setReflectionDraft(wrong.reflection ?? '')
    setEditingReflection(false)
    setTagDraft('')
  }, [wrong.id, wrong.reflection])

  const addDetailTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').slice(0, 12)
    if (!clean) return
    const current = wrong.tags ?? []
    if (current.includes(clean) || current.length >= 8) {
      setTagDraft('')
      return
    }
    updateWrong(wrong.id, { tags: [...current, clean] })
    setTagDraft('')
  }

  const removeDetailTag = (target: string) => {
    const next = (wrong.tags ?? []).filter((t) => t !== target)
    updateWrong(wrong.id, { tags: next.length ? next : undefined })
  }

  const saveReflection = () => {
    const trimmed = reflectionDraft.trim()
    updateWrong(wrong.id, { reflection: trimmed || undefined })
    setEditingReflection(false)
    notify(trimmed ? '反思笔记已保存。' : '已清空反思笔记。', 'success')
  }
  const kp = getKp(wrong.kpId)
  const subject = SUBJECTS[wrong.subject]
  const count = recommendedCount(wrong.kpId)
  const isMastered = wrong.status === 'mastered'
  const advice = wrong.errorReasons.length ? ERROR_REASON_ADVICE[wrong.errorReasons[0]] : '先让孩子说说当时是怎么想的，找到卡住的那一步，再一起看知识卡。'

  const toggleMastered = () => {
    if (isMastered) {
      updateWrong(wrong.id, {
        status: 'reviewing',
        nextReviewAt: dayOffset(1, 9),
        lastReviewedAt: Date.now(),
      })
      notify('已重新加入复习计划，明天再回顾一次。', 'info')
    } else {
      updateWrong(wrong.id, {
        status: 'mastered',
        reviewCount: Math.max(wrong.reviewCount, 1),
        lastReviewedAt: Date.now(),
        nextReviewAt: dayOffset(7, 9),
      })
      notify('已标记为“已掌握”，7 天后会再安排一次回顾。', 'success')
    }
  }

  const handleDelete = () => {
    deleteWrong(wrong.id)
    notify('已删除这道错题。', 'info')
    onClose()
  }

  return (
    <Modal open onClose={onClose} size="md" title="错题详情" subtitle={getKpLabel(wrong.kpId)}>
      <div className="detail-top">
        <div className="detail-badges">
          <SubjectBadge subject={wrong.subject} />
          <StatusBadge status={wrong.status} />
          <Stars value={wrong.difficulty} />
        </div>
        <div className="detail-meta">
          {wrong.source && <span>{wrong.source}</span>}
          <span><CalendarDays size={13} /> 录入于 {formatDateTime(wrong.createdAt)}</span>
          {wrong.nextReviewAt && !isMastered && (
            <span>下次复习：{relativeDate(wrong.nextReviewAt)}</span>
          )}
        </div>
      </div>

      <div className="detail-card stem-card" style={{ ['--subject-color' as string]: subject.color, ['--subject-soft' as string]: subject.soft }}>
        {wrong.passage && (
          <div className="passage-card small">
            <div className="passage-label"><BookOpen size={14} /> 阅读材料</div>
            <p>{wrong.passage}</p>
          </div>
        )}
        <div className="detail-stem">{wrong.stem}</div>
        {wrong.type === 'choice' && wrong.options && (
          <div className="detail-options">
            {wrong.options.map((option, index) => {
              const letter = String.fromCharCode(65 + index)
              const isCorrect = letter === wrong.correctAnswer
              const isStudent = letter === wrong.studentAnswer
              return (
                <div key={letter} className={`detail-option ${isCorrect ? 'is-correct' : ''} ${isStudent && !isCorrect ? 'is-wrong' : ''}`}>
                  <span className="option-letter">{letter}</span>
                  <span>{option}</span>
                  {isCorrect && <span className="option-tag right">正确答案</span>}
                  {isStudent && !isCorrect && <span className="option-tag wrong">孩子的选择</span>}
                </div>
              )
            })}
          </div>
        )}
        {wrong.imageDataUrl && (
          <figure className="detail-image">
            <div className="detail-image-label"><ImageIcon size={14} /> 原题图片</div>
            <img src={wrong.imageDataUrl} alt="原题图片" />
          </figure>
        )}
      </div>

      <div className="detail-answers">
        <div className="detail-answer wrong">
          <span>孩子的答案</span>
          <strong>{wrong.studentAnswer || '未作答'}</strong>
        </div>
        <div className="detail-answer right">
          <span>正确答案</span>
          <strong>{wrong.correctAnswer}</strong>
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-block">
          <h4>错误原因</h4>
          {wrong.errorReasons.length ? (
            <div className="reason-row">
              {wrong.errorReasons.map((reason) => (
                <ReasonChip key={reason} reason={reason} />
              ))}
            </div>
          ) : (
            <p className="muted-text">还没有标注错误原因，可以点“编辑”补充。</p>
          )}
        </div>
        <div className="detail-block">
          <h4>复习进度</h4>
          <p className="muted-text">
            {STATUS_META[wrong.status].description}
            {wrong.lastReviewedAt ? ` · 最近复习于 ${formatDateTime(wrong.lastReviewedAt)}` : ''}
          </p>
        </div>
      </div>

      {wrong.analysis && (
        <div className="detail-analysis">
          <h4><PencilLine size={15} /> 当时的错因分析</h4>
          <p>{wrong.analysis}</p>
        </div>
      )}

      <div className="detail-reflection">
        <div className="detail-reflection-head">
          <h4><NotebookPen size={15} /> 我的反思笔记</h4>
          {!editingReflection && (
            <button
              type="button"
              className="text-link"
              onClick={() => setEditingReflection(true)}
            >
              {wrong.reflection ? '修改笔记' : '写一句避坑提醒'}
            </button>
          )}
        </div>
        {editingReflection ? (
          <div className="detail-reflection-edit">
            <textarea
              className="textarea"
              rows={2}
              value={reflectionDraft}
              onChange={(event) => setReflectionDraft(event.target.value)}
              placeholder="写给下次的自己：这道题卡在哪一步？下次见到类似题先做什么？"
              aria-label="我的反思笔记"
              autoFocus
            />
            <div className="detail-reflection-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setReflectionDraft(wrong.reflection ?? '')
                  setEditingReflection(false)
                }}
              >
                取消
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={saveReflection}>
                <Check size={14} /> 保存笔记
              </button>
            </div>
          </div>
        ) : wrong.reflection ? (
          <p className="detail-reflection-text">{wrong.reflection}</p>
        ) : (
          <p className="muted-text small">还没有写反思笔记。订正完用一句话记下“下次怎么避免再错”，复习时最管用。</p>
        )}
      </div>

      <div className="detail-tags-block">
        <div className="detail-tags-head">
          <h4><Tag size={14} /> 自定义标签</h4>
          <div className="detail-tag-add">
            <input
              className="input input-xs"
              value={tagDraft}
              onChange={(event) => setTagDraft(event.target.value)}
              onKeyDown={(event) => {
                if ((event.key === 'Enter' || event.key === ',' || event.key === '，') && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  addDetailTag(tagDraft)
                }
              }}
              placeholder="加标签，回车确认"
              aria-label="添加标签"
              maxLength={12}
            />
            <button type="button" className="btn btn-secondary btn-xs" onClick={() => addDetailTag(tagDraft)} disabled={!tagDraft.trim()}>
              <Plus size={12} /> 添加
            </button>
          </div>
        </div>
        {(wrong.tags?.length ?? 0) > 0 ? (
          <div className="chip-wrap">
            {wrong.tags!.map((tag) => (
              <button
                key={tag}
                type="button"
                className="wrong-tag-chip is-removable"
                onClick={() => removeDetailTag(tag)}
                title="点击移除标签"
              >
                #{tag} <X size={11} />
              </button>
            ))}
          </div>
        ) : (
          <p className="muted-text small">还没有标签，可标记如「期中」「一模」「压轴题」方便考前集中刷。</p>
        )}
      </div>

      <div className="detail-advice">
        <div className="detail-advice-icon"><Lightbulb size={18} /></div>
        <div>
          <h4>下一步怎么帮孩子</h4>
          <p>{advice}</p>
          <p className="advice-soft">建议顺序：先让孩子复述当时的想法 → 看一遍「{kp.name}」的知识卡和例题 → 再做一组同类题检验。</p>
        </div>
      </div>

      <div className="detail-kp-link">
        <div>
          <span className="eyebrow">所属板块</span>
          <strong>{kp.module} · {kp.name}</strong>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenInsights(wrong)}>
          <Target size={15} /> 查看该科分析
        </button>
      </div>

      {confirmDelete && (
        <div className="delete-confirm">
          <div>
            <strong>确认删除这道错题？</strong>
            <p>删除后无法恢复，相关的错题记录会从学情分析中移除。</p>
          </div>
          <div className="delete-confirm-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>取消</button>
            <button type="button" className="btn btn-danger btn-sm" onClick={handleDelete}>确认删除</button>
          </div>
        </div>
      )}

      <div className="detail-footer">
        <div className="detail-footer-left">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEdit(wrong)}>
            <PencilLine size={15} /> 编辑
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={toggleMastered}>
            {isMastered ? <RefreshCw size={15} /> : <CheckCircle2 size={15} />}
            {isMastered ? '重新加入复习' : '标记已掌握'}
          </button>
          <button type="button" className="btn btn-ghost btn-sm danger-text" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={15} /> 删除
          </button>
        </div>
        <div className="detail-footer-right">
          <button type="button" className="btn btn-secondary" onClick={() => onStartLesson(wrong.kpId)}>
            <BookOpen size={16} /> 跟着思路学
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onStartSimilar(wrong)}>
            练同类题 · {count} 道 <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </Modal>
  )
}
