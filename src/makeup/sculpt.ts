import { hexToRgb } from './color'
import type { Point } from './geometry'

type XY = { x: number; y: number }

// Face ka important points
const FACE_LEFT = 234
const FACE_RIGHT = 454
const MOUTH_LEFT = 61
const MOUTH_RIGHT = 291
const JAWLINE = [58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288]
const NOSE_BRIDGE = [168, 6, 197, 195, 5]
const LEFT_CHEEKBONE = [116, 117, 123]
const RIGHT_CHEEKBONE = [345, 346, 352]
const CUPIDS_BOW = 0

export const CONTOUR_SHADES = [
  { name: 'Light', color: '#8a6a58' },
  { name: 'Medium', color: '#6b4a3a' },
  { name: 'Deep', color: '#4a3026' },
]

export const HIGHLIGHT_SHADES = [
  { name: 'Pearl', color: '#fff4e8' },
  { name: 'Champagne', color: '#f6dfb8' },
  { name: 'Gold', color: '#f0c987' },
  { name: 'Rose Gold', color: '#f3c2b0' },
]

// ===== Sana helpers =====
const dist = (a: XY, b: XY) => Math.hypot(b.x - a.x, b.y - a.y)
const lerp = (a: XY, b: XY, t: number): XY => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const avg = (pts: XY[]): XY => ({
  x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
  y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
})

function transparent(color: string) {
  const { r, g, b } = hexToRgb(color)
  return `rgba(${r}, ${g}, ${b}, 0)`
}

function strokeThrough(ctx: CanvasRenderingContext2D, pts: XY[]) {
  ctx.beginPath()
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.stroke()
}

function softSpot(ctx: CanvasRenderingContext2D, c: XY, radius: number, color: string) {
  const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radius)
  grad.addColorStop(0, color)
  grad.addColorStop(1, transparent(color))
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(c.x, c.y, radius, 0, Math.PI * 2)
  ctx.fill()
}

// ===== Contour (shadow) =====
export function paintContourMask(
  cctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
  color: string,
) {
  const px = (i: number): XY => ({ x: face[i].x * w, y: face[i].y * h })
  const faceWidth = dist(px(FACE_LEFT), px(FACE_RIGHT))

  cctx.save()
  cctx.lineCap = 'round'
  cctx.lineJoin = 'round'
  cctx.filter = `blur(${faceWidth * 0.03}px)`

  // 1. Gaala ko haddi muni ko khaal: kaan najik bata mukh ko kuna tira, bistarai haraudai
  const sides: [number, number][] = [
    [FACE_LEFT, MOUTH_LEFT],
    [FACE_RIGHT, MOUTH_RIGHT],
  ]
  for (const [edgeIdx, mouthIdx] of sides) {
    const start = px(edgeIdx)
    const end = lerp(start, px(mouthIdx), 0.55)
    const grad = cctx.createLinearGradient(start.x, start.y, end.x, end.y)
    grad.addColorStop(0, color)
    grad.addColorStop(1, transparent(color))
    cctx.strokeStyle = grad
    cctx.lineWidth = faceWidth * 0.06
    strokeThrough(cctx, [start, end])
  }

  // 2. Jaw ko line
  cctx.strokeStyle = color
  cctx.lineWidth = faceWidth * 0.04
  strokeThrough(cctx, JAWLINE.map(px))

  // 3. Naak ko dubai side: dandi bata dubai tira ali sarera patlo line
  const bridge = NOSE_BRIDGE.map(px)
  const top = bridge[0]
  const bottom = bridge[bridge.length - 1]
  const len = dist(top, bottom)
  const nx = -(bottom.y - top.y) / len
  const ny = (bottom.x - top.x) / len
  const offset = faceWidth * 0.035
  cctx.lineWidth = faceWidth * 0.015
  for (const side of [1, -1]) {
    strokeThrough(
      cctx,
      bridge.map((p) => ({ x: p.x + nx * offset * side, y: p.y + ny * offset * side })),
    )
  }

  cctx.restore()
}

export function applyContour(
  ctx: CanvasRenderingContext2D,
  contourLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = intensity * 0.6
  ctx.drawImage(contourLayer, 0, 0)
  ctx.restore()
}

// ===== Highlight (light) =====
export function paintHighlightMask(
  gctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
  color: string,
) {
  const px = (i: number): XY => ({ x: face[i].x * w, y: face[i].y * h })
  const faceWidth = dist(px(FACE_LEFT), px(FACE_RIGHT))

  gctx.save()
  gctx.lineCap = 'round'
  gctx.filter = `blur(${faceWidth * 0.015}px)`

  // 1. Cheekbone ko mathi
  softSpot(gctx, avg(LEFT_CHEEKBONE.map(px)), faceWidth * 0.07, color)
  softSpot(gctx, avg(RIGHT_CHEEKBONE.map(px)), faceWidth * 0.07, color)

  // 2. Naak ko dandi (tuppo samma haina)
  gctx.strokeStyle = color
  gctx.lineWidth = faceWidth * 0.012
  strokeThrough(gctx, NOSE_BRIDGE.slice(0, 4).map(px))

  // 3. Cupid's bow: mathi ko oth ko bichko "V" bhanda ali mathi
  const bow = px(CUPIDS_BOW)
  softSpot(gctx, { x: bow.x, y: bow.y - faceWidth * 0.012 }, faceWidth * 0.025, color)

  gctx.restore()
}

export function applyHighlight(
  ctx: CanvasRenderingContext2D,
  highlightLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  // Pass 1: chhala ko texture rakhera ujyalo
  ctx.globalCompositeOperation = 'soft-light'
  ctx.globalAlpha = intensity
  ctx.drawImage(highlightLayer, 0, 0)
  // Pass 2: halka chamak (glow)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = intensity * 0.3
  ctx.drawImage(highlightLayer, 0, 0)
  ctx.restore()
}