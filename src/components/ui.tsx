import { useEffect, useId } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Check, CheckCircle2, Info, Star, X } from 'lucide-react'
import type { ErrorReason, SubjectId, WrongStatus } from '../types'
import type { MasteryLevel, MasteryTone } from '../lib/analytics'
import { ERROR_REASON_COLORS, STATUS_META, SUBJECTS } from '../data/subjects'
import { useApp } from '../state/AppContext'

export function SubjectBadge({ subject, size = 'md' }: { subject: SubjectId; size?: 'sm' | 'md' }) {
  const meta = SUBJECTS[subject]
  return (
    <span
      className={`subject-badge subject-${subject} ${size === 'sm' ? 'subject-badge-sm' : ''}`}
      style={{ ['--subject-color' as string]: meta.color, ['--subject-soft' as string]: meta.soft }}
    >
      <span className="subject-dot">{meta.shortName}</span>
      {meta.name}
    </span>
  )
}

export function MasteryBadge({ level }: { level: MasteryLevel }) {
  return <span className={`tone-badge tone-${level.tone}`}>{level.label}</span>
}

export function ToneBadge({ tone, children }: { tone: MasteryTone; children: ReactNode }) {
  return <span className={`tone-badge tone-${tone}`}>{children}</span>
}

export function StatusBadge({ status }: { status: WrongStatus }) {
  const meta = STATUS_META[status]
  return <span className={`tone-badge tone-${meta.tone}`}>{meta.label}</span>
}

export function ReasonChip({ reason }: { reason: ErrorReason }) {
  return (
    <span className="reason-chip" style={{ ['--reason-color' as string]: ERROR_REASON_COLORS[reason] }}>
      {reason}
    </span>
  )
}

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-label={`难度 ${value} 星`}>
      {[1, 2, 3].map((n) => (
        <Star key={n} size={size} strokeWidth={1.8} className={n <= value ? 'star-on' : 'star-off'} fill={n <= value ? 'currentColor' : 'none'} />
      ))}
    </span>
  )
}

export function ProgressRing({
  value,
  size = 96,
  stroke = 9,
  color = 'var(--forest)',
  track = 'var(--line-soft)',
  children,
}: {
  value: number
  size?: number
  stroke?: number
  color?: string
  track?: string
  children?: ReactNode
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, value))
  const dash = (clamped / 100) * circumference
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray 600ms ease' }}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="modal-overlay" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : '对话框'}>
        {(title || subtitle) && (
          <div className="modal-head">
            <div>
              {title && <h3 className="modal-title">{title}</h3>}
              {subtitle && <p className="modal-subtitle">{subtitle}</p>}
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
              <X size={20} />
            </button>
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h4>{title}</h4>
      {description && <p>{description}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

export function ToastHost() {
  const { toast, dismissToast } = useApp()
  if (!toast) return null
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'warn' || toast.tone === 'error' ? AlertTriangle : Info
  return (
    <div className={`toast toast-${toast.tone}`} role="status" aria-live="polite">
      <Icon size={18} />
      <span>{toast.message}</span>
      <button type="button" className="toast-close" onClick={dismissToast} aria-label="关闭提示">
        <X size={15} />
      </button>
    </div>
  )
}

export function StepDots({ current, total }: { current: number; total: number }) {
  return (
    <div className="step-dots" aria-label={`第 ${current} 步，共 ${total} 步`}>
      {Array.from({ length: total }).map((_, index) => (
        <span key={index} className={index < current ? 'step-dot done' : index === current ? 'step-dot active' : 'step-dot'} />
      ))}
    </div>
  )
}

export function CheckMark({ checked, label }: { checked: boolean; label: string }) {
  return (
    <span className={`check-mark ${checked ? 'is-checked' : ''}`}>
      <span className="check-mark-box">{checked && <Check size={13} strokeWidth={3} />}</span>
      {label}
    </span>
  )
}

export function Divider() {
  return <div className="divider" />
}

export function useSvgId(prefix: string): string {
  const id = useId()
  return `${prefix}-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`
}
