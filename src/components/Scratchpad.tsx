import { useCallback, useEffect, useRef, useState } from 'react'
import { Eraser, PenTool, Trash2, Undo2, X } from 'lucide-react'

interface ScratchpadProps {
  /** 切题时变化，用于自动清空上一题草稿 */
  questionKey: string
  onClose: () => void
}

interface Stroke {
  color: string
  width: number
  eraser: boolean
  points: { x: number; y: number }[]
}

const PEN_COLORS = [
  { id: 'ink', label: '墨黑', value: '#1d2d25' },
  { id: 'blue', label: '蓝笔', value: '#28548a' },
  { id: 'red', label: '红笔', value: '#c94d3b' },
]

export default function Scratchpad({ questionKey, onClose }: ScratchpadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [color, setColor] = useState(PEN_COLORS[0].value)
  const [eraser, setEraser] = useState(false)
  const activeStrokeRef = useRef<Stroke | null>(null)

  // 切到下一题时自动清空草稿，避免旧算式干扰新题
  useEffect(() => {
    activeStrokeRef.current = null
    setStrokes([])
  }, [questionKey])

  const redraw = useCallback((list: Stroke[], live?: Stroke | null) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const rect = canvas.getBoundingClientRect()
    const targetW = Math.max(1, Math.round(rect.width * dpr))
    const targetH = Math.max(1, Math.round(rect.height * dpr))
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const drawOne = (stroke: Stroke) => {
      if (!stroke.points.length) return
      ctx.save()
      ctx.globalCompositeOperation = stroke.eraser ? 'destination-out' : 'source-over'
      ctx.strokeStyle = stroke.color
      ctx.lineWidth = stroke.width * dpr
      ctx.beginPath()
      const first = stroke.points[0]
      ctx.moveTo(first.x * canvas.width, first.y * canvas.height)
      if (stroke.points.length === 1) {
        ctx.lineTo(first.x * canvas.width + 0.5, first.y * canvas.height + 0.5)
      } else {
        for (let i = 1; i < stroke.points.length; i += 1) {
          const p = stroke.points[i]
          ctx.lineTo(p.x * canvas.width, p.y * canvas.height)
        }
      }
      ctx.stroke()
      ctx.restore()
    }

    for (const s of list) drawOne(s)
    if (live) drawOne(live)
  }, [])

  useEffect(() => {
    redraw(strokes, activeStrokeRef.current)
  }, [strokes, redraw])

  useEffect(() => {
    const onResize = () => redraw(strokes, activeStrokeRef.current)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [strokes, redraw])

  const toNorm = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const box = canvas.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (event.clientX - box.left) / Math.max(1, box.width))),
      y: Math.max(0, Math.min(1, (event.clientY - box.top) / Math.max(1, box.height))),
    }
  }

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const stroke: Stroke = {
      color,
      width: eraser ? 18 : 2.6,
      eraser,
      points: [toNorm(event)],
    }
    activeStrokeRef.current = stroke
    redraw(strokes, stroke)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const current = activeStrokeRef.current
    if (!current) return
    event.preventDefault()
    current.points.push(toNorm(event))
    redraw(strokes, current)
  }

  const finishStroke = () => {
    const current = activeStrokeRef.current
    if (!current) return
    activeStrokeRef.current = null
    setStrokes((prev) => [...prev, current])
  }

  const undo = () => {
    setStrokes((prev) => prev.slice(0, -1))
  }

  const clear = () => {
    activeStrokeRef.current = null
    setStrokes([])
  }

  return (
    <section className="scratchpad" role="region" aria-label="手写草稿板">
      <div className="scratchpad-head">
        <div className="scratchpad-title">
          <PenTool size={15} />
          <strong>草稿纸</strong>
          <span>支持鼠标、触屏与手写笔，切题自动清空</span>
        </div>
        <div className="scratchpad-tools">
          <div className="scratchpad-colors" role="group" aria-label="画笔颜色">
            {PEN_COLORS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`color-dot ${!eraser && color === item.value ? 'is-active' : ''}`}
                style={{ backgroundColor: item.value }}
                aria-label={item.label}
                title={item.label}
                onClick={() => {
                  setColor(item.value)
                  setEraser(false)
                }}
              />
            ))}
          </div>
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${eraser ? 'is-tool-active' : ''}`}
            onClick={() => setEraser((prev) => !prev)}
            aria-pressed={eraser}
          >
            <Eraser size={14} /> 橡皮
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={undo} disabled={!strokes.length}>
            <Undo2 size={14} /> 撤销
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={clear} disabled={!strokes.length}>
            <Trash2 size={14} /> 清空
          </button>
          <button type="button" className="icon-btn subtle" aria-label="收起草稿纸" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="scratchpad-stage">
        <canvas
          ref={canvasRef}
          className={`scratchpad-canvas ${eraser ? 'is-eraser' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
        {strokes.length === 0 && (
          <span className="scratchpad-placeholder" aria-hidden="true">在这里列竖式、画线段图或验算…</span>
        )}
      </div>
    </section>
  )
}
