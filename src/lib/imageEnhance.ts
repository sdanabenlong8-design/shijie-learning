/**
 * 图片识别前的预处理：灰度化 + 局部背景归一化（去阴影）+ 对比度拉伸。
 * 仅用于提升 OCR 识别率，不影响保存给孩子的彩色原题图片。
 */
export function enhanceForOcr(source: HTMLCanvasElement): HTMLCanvasElement {
  const width = source.width
  const height = source.height
  if (width < 2 || height < 2) return source
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx) return source
  let image: ImageData
  try {
    image = ctx.getImageData(0, 0, width, height)
  } catch {
    return source
  }
  const data = image.data
  const total = width * height
  const gray = new Float32Array(total)
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
  }

  // 积分图：快速估计每个像素周围的背景亮度
  const stride = width + 1
  const integral = new Float64Array(stride * (height + 1))
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0
    const rowOffset = y * width
    const prevOffset = y * stride
    const curOffset = (y + 1) * stride
    for (let x = 0; x < width; x += 1) {
      rowSum += gray[rowOffset + x]
      integral[curOffset + x + 1] = integral[prevOffset + x + 1] + rowSum
    }
  }

  const radius = Math.max(10, Math.round(Math.min(width, height) / 22))
  const normalized = new Float32Array(total)
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius)
    const y1 = Math.min(height, y + radius + 1)
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius)
      const x1 = Math.min(width, x + radius + 1)
      const sum =
        integral[y1 * stride + x1] -
        integral[y0 * stride + x1] -
        integral[y1 * stride + x0] +
        integral[y0 * stride + x0]
      const bg = sum / ((y1 - y0) * (x1 - x0))
      const g = gray[y * width + x]
      // 用局部背景归一化：阴影处背景偏暗，归一化后文字与纸面的对比更一致
      normalized[y * width + x] = bg > 12 ? (g / bg) * 255 : g
    }
  }

  // 对比度拉伸：去掉两端各 2% 的极值后再映射到 0–255
  const hist = new Uint32Array(256)
  for (let p = 0; p < total; p += 1) {
    hist[Math.max(0, Math.min(255, Math.round(normalized[p])))] += 1
  }
  const cut = total * 0.02
  let low = 0
  let high = 255
  let acc = 0
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v]
    if (acc >= cut) {
      low = v
      break
    }
  }
  acc = 0
  for (let v = 255; v >= 0; v -= 1) {
    acc += hist[v]
    if (acc >= cut) {
      high = v
      break
    }
  }
  const span = Math.max(1, high - low)

  const out = new Uint8ClampedArray(data.length)
  for (let p = 0, i = 0; p < total; p += 1, i += 4) {
    let v = ((normalized[p] - low) / span) * 255
    if (v < 0) v = 0
    else if (v > 255) v = 255
    // 轻度 S 形曲线：压暗文字、提亮纸面
    const t = v / 255
    const curved = t < 0.5 ? 0.5 * Math.pow(t * 2, 1.25) : 1 - 0.5 * Math.pow((1 - t) * 2, 1.25)
    const value = curved * 255
    out[i] = value
    out[i + 1] = value
    out[i + 2] = value
    out[i + 3] = 255
  }

  const target = document.createElement('canvas')
  target.width = width
  target.height = height
  const tctx = target.getContext('2d')
  if (!tctx) return source
  tctx.putImageData(new ImageData(out, width, height), 0, 0)
  return target
}
