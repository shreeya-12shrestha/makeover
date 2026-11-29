import { hexToRgb } from './color'
import type { Point } from './geometry'
import type { FaceShape } from '../analysis/faceShape'

// Gaala ko "apple" banaune landmarks: baya ra daya
const LEFT_CHEEK = [50, 117, 123, 187, 205]
const RIGHT_CHEEK = [280, 346, 352, 411, 425]
// Face ko kinara (kaan tira) ra temple
const FACE_LEFT = 234
const FACE_RIGHT = 454
const TEMPLE_LEFT = 127
const TEMPLE_RIGHT = 356

export const BLUSH_SHADES = [
  { name: 'None', color: '' },
  { name: 'Peach', color: '#e8957a' },
  { name: 'Pink', color: '#e07a95' },
  { name: 'Rose', color: '#c95b6e' },
  { name: 'Coral', color: '#e9725a' },
  { name: 'Berry', color: '#a8476a' },
]

// ===== Makeup artist ko rules: shape anusar blush kasari lagaune =====
type BlushPlan = {
  lift: number // center lai apple bata temple tira kati sarne (0-1)
  tilt: number // 0 = seedha kaan tira, 1 = temple tira tirchhe
  stretch: number // kati lamo (1 = gola)
  size: number // face ko chaudai ko kati bhaag
}

const BLUSH_PLANS: Record<FaceShape, BlushPlan> = {
  oval: { lift: 0.1, tilt: 0.5, stretch: 1.5, size: 0.12 },
  round: { lift: 0.3, tilt: 0.9, stretch: 1.9, size: 0.11 },
  square: { lift: 0.1, tilt: 0.4, stretch: 1.3, size: 0.13 },
  long: { lift: 0.0, tilt: 0.0, stretch: 1.8, size: 0.12 },
  heart: { lift: 0.0, tilt: 0.3, stretch: 1.4, size: 0.12 },
}

function averagePoint(face: Point[], indices: number[], w: number, h: number) {
  let x = 0
  let y = 0
  for (const idx of indices) {
    x += face[idx].x
    y += face[idx].y
  }
  return { x: (x / indices.length) * w, y: (y / indices.length) * h }
}

export function paintBlushMask(
  bctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
  color: string,
  shape: FaceShape = 'oval',
) {
  const plan = BLUSH_PLANS[shape]
  const px = (i: number) => ({ x: face[i].x * w, y: face[i].y * h })
  const left = px(FACE_LEFT)
  const right = px(FACE_RIGHT)
  const faceWidth = Math.hypot(right.x - left.x, right.y - left.y)
  const radius = faceWidth * plan.size
  const { r, g, b } = hexToRgb(color)

  const sides: [number[], number, number][] = [
    [LEFT_CHEEK, FACE_LEFT, TEMPLE_LEFT],
    [RIGHT_CHEEK, FACE_RIGHT, TEMPLE_RIGHT],
  ]

  for (const [cheek, edgeIdx, templeIdx] of sides) {
    const apple = averagePoint(face, cheek, w, h)
    const edge = px(edgeIdx)
    const temple = px(templeIdx)

    // Direction: kaan tira (tilt 0) ra temple tira (tilt 1) ko bich
    const hx = edge.x - apple.x
    const hy = edge.y - apple.y
    const tx = temple.x - apple.x
    const ty = temple.y - apple.y
    const dx = hx + (tx - hx) * plan.tilt
    const dy = hy + (ty - hy) * plan.tilt
    const dLen = Math.hypot(dx, dy)
    const ux = dx / dLen
    const uy = dy / dLen

    // Center: apple bata temple tira ali sarne, ani naak tira napasos bhanera bahira tira ali
    const shift = radius * (plan.stretch - 1) * 0.5
    const cx = apple.x + (temple.x - apple.x) * plan.lift + ux * shift
    const cy = apple.y + (temple.y - apple.y) * plan.lift + uy * shift

    // Lamo, tirchhe, bistarai haraaune shape
    bctx.save()
    bctx.translate(cx, cy)
    bctx.rotate(Math.atan2(uy, ux))
    bctx.scale(plan.stretch, 1)
    const grad = bctx.createRadialGradient(0, 0, 0, 0, 0, radius)
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.8)`)
    grad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.35)`)
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    bctx.fillStyle = grad
    bctx.beginPath()
    bctx.arc(0, 0, radius, 0, Math.PI * 2)
    bctx.fill()
    bctx.restore()
  }
}

export function applyBlush(
  ctx: CanvasRenderingContext2D,
  blushLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = intensity
  ctx.drawImage(blushLayer, 0, 0)
  ctx.restore()
}