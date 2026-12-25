import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Crop, Maximize2, RotateCcw, RotateCw, X } from 'lucide-react'

interface ImageCropperProps {
  file: File
  onCancel: () => void
  onConfirm: (croppedFile: File) => void
}

interface CropRect {
  /** 全部为 0–1 归一化比例 */
  x: number
  y: number
  w: number
  h: number
}

type DragMode = 'draw' | 'move' | 'nw' | 'ne' | 'sw' | 'se'

const FULL_RECT: CropRect = { x: 0, y: 0, w: 1, h: 1 }
const MIN_SIZE = 0.08

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('无法读取这张图片'))
    img.src = url
  })
}

function renderRotatedCanvas(img: HTMLImageElement, angle: number, maxSide = 2000): HTMLCanvasElement {
  const naturalW = img.naturalWidth || img.width
  const naturalH = img.naturalHeight || img.height
  const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH, 1))
  const w = Math.max(1, Math.round(naturalW * scale))
  const h = Math.max(1, Math.round(naturalH * scale))
  const quarter = ((angle % 360) + 360) % 360
  const swap = quarter === 90 || quarter === 270
  const canvas = document.createElement('canvas')
  canvas.width = swap ? h : w
  canvas.height = swap ? w : h
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((quarter * Math.PI) / 180)
  ctx.drawImage(img, -w / 2, -h / 2, w, h)
  return canvas
}

export default function ImageCropper({ file, onCancel, onConfirm }: ImageCropperProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null)
  const [loadError, setLoadError] = useState('')
  const [angle, setAngle] = useState(0)
  const [rect, setRect] = useState<CropRect>(FULL_RECT)
  const [busy, setBusy] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    mode: DragMode
    startX: number
    startY: number
    origin: CropRect
  } | null>(null)

  useEffect(() => {
    const url = URL.createObjectURL(file)
    let cancelled = false
    loadImage(url)
      .then((img) => {
        if (!cancelled) {
          setImgEl(img)
          setLoadError('')
        }
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : '图片加载失败')
      })
    return () => {
      cancelled = true
      URL.revokeObjectURL(url)
    }
  }, [file])

  const rotated = useMemo(() => {
    if (!imgEl) return null
    const canvas = renderRotatedCanvas(imgEl, angle)
    return {
      canvas,
      width: canvas.width,
      height: canvas.height,
      previewUrl: canvas.toDataURL('image/jpeg', 0.86),
    }
  }, [imgEl, angle])

  const rotateBy = (delta: number) => {
    setAngle((prev) => (((prev + delta) % 360) + 360) % 360)
    setRect(FULL_RECT)
  }

  const resetAll = () => {
    setAngle(0)
    setRect(FULL_RECT)
  }

  const pointToNorm = (clientX: number, clientY: number) => {
    const el = stageRef.current
    if (!el) return { x: 0, y: 0 }
    const box = el.getBoundingClientRect()
    return {
      x: clamp((clientX - box.left) / Math.max(1, box.width), 0, 1),
      y: clamp((clientY - box.top) / Math.max(1, box.height), 0, 1),
    }
  }

  const startDrag = (mode: DragMode, event: React.PointerEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const pt = pointToNorm(event.clientX, event.clientY)
    ;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
    dragRef.current = { mode, startX: pt.x, startY: pt.y, origin: rect }
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const drag = dragRef.current
    if (!drag) return
    event.preventDefault()
    const pt = pointToNorm(event.clientX, event.clientY)
    const { mode, startX, startY, origin } = drag
    if (mode === 'draw') {
      const x0 = Math.min(startX, pt.x)
      const y0 = Math.min(startY, pt.y)
      const w = Math.abs(pt.x - startX)
      const h = Math.abs(pt.y - startY)
      if (w >= 0.02 && h >= 0.02) {
        setRect({ x: x0, y: y0, w: Math.max(MIN_SIZE, Math.min(w, 1 - x0)), h: Math.max(MIN_SIZE, Math.min(h, 1 - y0)) })
      }
      return
    }
    if (mode === 'move') {
      const dx = pt.x - startX
      const dy = pt.y - startY
      setRect({
        ...origin,
        x: clamp(origin.x + dx, 0, 1 - origin.w),
        y: clamp(origin.y + dy, 0, 1 - origin.h),
      })
      return
    }
    const right = origin.x + origin.w
    const bottom = origin.y + origin.h
    let x0 = origin.x
    let y0 = origin.y
    let x1 = right
    let y1 = bottom
    if (mode === 'nw' || mode === 'sw') x0 = clamp(pt.x, 0, right - MIN_SIZE)
    if (mode === 'ne' || mode === 'se') x1 = clamp(pt.x, origin.x + MIN_SIZE, 1)
    if (mode === 'nw' || mode === 'ne') y0 = clamp(pt.y, 0, bottom - MIN_SIZE)
    if (mode === 'sw' || mode === 'se') y1 = clamp(pt.y, origin.y + MIN_SIZE, 1)
    setRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
  }

  const endDrag = () => {
    dragRef.current = null
  }

  const confirmCrop = async () => {
    if (!rotated || busy) return
    setBusy(true)
    try {
      const sx = Math.round(rect.x * rotated.width)
      const sy = Math.round(rect.y * rotated.height)
      const sw = Math.max(16, Math.round(rect.w * rotated.width))
      const sh = Math.max(16, Math.round(rect.h * rotated.height))
      const out = document.createElement('canvas')
      out.width = sw
      out.height = sh
      const ctx = out.getContext('2d')
      if (!ctx) throw new Error('无法导出裁剪图片')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, sw, sh)
      ctx.drawImage(rotated.canvas, sx, sy, sw, sh, 0, 0, sw, sh)
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('无法生成裁剪文件')
      const croppedFile = new File([blob], file.name, { type: 'image/png', lastModified: Date.now() })
      onConfirm(croppedFile)
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : '裁剪失败')
    } finally {
      setBusy(false)
    }
  }

  const cropPx = rotated
    ? {
        w: Math.max(1, Math.round(rect.w * rotated.width)),
        h: Math.max(1, Math.round(rect.h * rotated.height)),
      }
    : null

  return (
    <div className="cropper-panel" role="region" aria-label="裁剪与旋转图片">
      <div className="cropper-head">
        <div>
          <h4><Crop size={16} /> 裁剪与旋转 · {file.name}</h4>
          <p>在图上拖出想识别的错题区域（避开涂改和无关题目），识别准确率会高很多。</p>
        </div>
        <button type="button" className="icon-btn subtle" aria-label="关闭裁剪" onClick={onCancel}>
          <X size={17} />
        </button>
      </div>

      <div className="cropper-toolbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotateBy(-90)} disabled={!rotated || busy}>
          <RotateCcw size={15} /> 向左转 90°
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => rotateBy(90)} disabled={!rotated || busy}>
          <RotateCw size={15} /> 向右转 90°
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={resetAll} disabled={!rotated || busy}>
          <Maximize2 size={14} /> 重置全图
        </button>
        {cropPx && (
          <span className="cropper-meta">
            角度 {angle}° · 选区 {cropPx.w} × {cropPx.h} px
          </span>
        )}
      </div>

      {loadError && <div className="file-alert is-error">{loadError}</div>}

      {rotated && (
        <div className="cropper-viewport">
          <div
            ref={stageRef}
            className="cropper-stage"
            onPointerDown={(event) => startDrag('draw', event)}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <img src={rotated.previewUrl} alt="待裁剪图片" draggable={false} />
            <div
              className="cropper-box"
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`,
                height: `${rect.h * 100}%`,
              }}
              onPointerDown={(event) => startDrag('move', event)}
            >
              <span className="cropper-handle is-nw" onPointerDown={(event) => startDrag('nw', event)} />
              <span className="cropper-handle is-ne" onPointerDown={(event) => startDrag('ne', event)} />
              <span className="cropper-handle is-sw" onPointerDown={(event) => startDrag('sw', event)} />
              <span className="cropper-handle is-se" onPointerDown={(event) => startDrag('se', event)} />
            </div>
          </div>
        </div>
      )}

      <div className="cropper-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>
          取消
        </button>
        <button type="button" className="btn btn-primary" onClick={confirmCrop} disabled={!rotated || busy}>
          <Check size={16} /> {busy ? '正在裁剪…' : '确认裁剪并识别'}
        </button>
      </div>
    </div>
  )
}
