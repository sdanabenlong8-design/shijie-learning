import { useState } from 'react'
import { Plus, Tag, X } from 'lucide-react'

export const PRESET_TAGS = ['期中', '期末', '月考', '一模', '压轴题', '高频易错']

interface BatchMetaBarProps {
  idPrefix: string
  source: string
  onSourceChange: (value: string) => void
  tags: string[]
  onTagsChange: (next: string[]) => void
  sourcePlaceholder?: string
  sourceHint?: string
}

export default function BatchMetaBar({
  idPrefix,
  source,
  onSourceChange,
  tags,
  onTagsChange,
  sourcePlaceholder = '如：高一期中物理卷（留空保留每题原来源）',
  sourceHint = '填写后统一应用到本次导入的全部错题',
}: BatchMetaBarProps) {
  const [draft, setDraft] = useState('')

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').slice(0, 12)
    if (!clean) return
    if (!tags.includes(clean) && tags.length < 8) {
      onTagsChange([...tags, clean])
    }
    setDraft('')
  }

  const removeTag = (target: string) => {
    onTagsChange(tags.filter((t) => t !== target))
  }

  return (
    <div className="batch-meta-bar">
      <div className="batch-meta-head">
        <Tag size={14} />
        <strong>统一来源与标签</strong>
        <span>{sourceHint}</span>
      </div>
      <div className="batch-meta-grid">
        <div className="field">
          <label className="label" htmlFor={`${idPrefix}-source`}>
            统一来源 <span className="label-soft">选填</span>
          </label>
          <input
            id={`${idPrefix}-source`}
            className="input input-sm"
            value={source}
            onChange={(event) => onSourceChange(event.target.value)}
            placeholder={sourcePlaceholder}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor={`${idPrefix}-tag`}>
            统一标签 <span className="label-soft">选填 · 最多 8 个</span>
          </label>
          <div className="tag-editor-row">
            <input
              id={`${idPrefix}-tag`}
              className="input input-sm"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if ((event.key === 'Enter' || event.key === ',' || event.key === '，') && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  addTag(draft)
                }
              }}
              placeholder="输入标签后回车添加"
              maxLength={12}
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => addTag(draft)} disabled={!draft.trim()}>
              <Plus size={14} /> 添加
            </button>
          </div>
        </div>
      </div>
      <div className="chip-wrap">
        {PRESET_TAGS.map((preset) => {
          const active = tags.includes(preset)
          return (
            <button
              key={preset}
              type="button"
              className={`chip chip-sm ${active ? 'is-active' : ''}`}
              onClick={() => (active ? removeTag(preset) : addTag(preset))}
            >
              #{preset}
            </button>
          )
        })}
        {tags
          .filter((t) => !PRESET_TAGS.includes(t))
          .map((custom) => (
            <button key={custom} type="button" className="chip chip-sm is-active" onClick={() => removeTag(custom)}>
              #{custom} <X size={12} />
            </button>
          ))}
      </div>
    </div>
  )
}
