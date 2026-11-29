import { hexToRgb } from './color'
import type { Point } from './geometry'
import type { FaceShape } from '../analysis/faceShape'

type XY = { x: number; y: number }

// Face ka important points
const FACE_LEFT = 234
const FACE_RIGHT = 454
const UPPER_LEFT = 127 // kaan ko mathi tira (temple najik)
const UPPER_RIGHT = 356
const MOUTH_LEFT = 61
const MOUTH_RIGHT = 291
const TEMPLES = [21, 251]
const JAW_CORNERS = [172, 397]
const JAWLINE = [58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288]
const NOSE_BRIDGE = [168, 6, 197, 195, 5]
const LEFT_CHEEKBONE = [116, 117, 123]
const RIGHT_CHEEKBONE = [345, 346, 352]
const CUPIDS_BOW = 0
const FOREHEAD_TOP = 10
const GLABELLA = 9 // dui eyebrow ko bich
const LOWER_LIP_BOTTOM = 17
const CHIN = 152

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

// ===== Makeup artist ko rules: shape anusar kaha ke garne =====
type SculptPlan = {
  cheekLift: number // gaala ko contour kaha bata suru: 0 = gaala ko kinara, 1 = temple najik
  cheekReach: number // mukh ko kuna tira kati samma jaane (0-1)
  jaw: 'full' | 'soft' | 'corners'
  temples: boolean
  hairline: boolean
  centerHighlight: boolean // nidhar ra chin ko bich ma highlight
}

const SCULPT_PLANS: Record<FaceShape, SculptPlan> = {
  oval: { cheekLift: 0, cheekReach: 0.5, jaw: 'soft', temples: false, hairline: false, centerHighlight: false },
  round: { cheekLift: 0.5, cheekReach: 0.6, jaw: 'full', temples: true, hairline: false, centerHighlight: true },
  square: { cheekLift: 0.3, cheekReach: 0.45, jaw: 'corners', temples: true, hairline: false, centerHighlight: true },
  long: { cheekLift: 0, cheekReach: 0.4, jaw: 'soft', temples: false, hairline: true, centerHighlight: false },
  heart: { cheekLift: 0.2, cheekReach: 0.45, jaw: 'soft', temples: true, hairline: false, centerHighlight: false },
}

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
  shape: FaceShape = 'oval',
) {
  const plan = SCULPT_PLANS[shape]
  const px = (i: number): XY => ({ x: face[i].x * w, y: face[i].y * h })
  const faceWidth = dist(px(FACE_LEFT), px(FACE_RIGHT))

  // Face ko "mathi" direction (chin bata nidhar tira)
  const chin = px(CHIN)
  const top = px(FOREHEAD_TOP)
  const upLen = dist(chin, top)
  const upX = (top.x - chin.x) / upLen
  const upY = (top.y - chin.y) / upLen

  cctx.save()
  cctx.lineCap = 'round'
  cctx.lineJoin = 'round'
  cctx.filter = `blur(${faceWidth * 0.03}px)`

  // 1. Gaala ko haddi muni ko khaal
  const sides: [number, number, number][] = [
    [FACE_LEFT, UPPER_LEFT, MOUTH_LEFT],
    [FACE_RIGHT, UPPER_RIGHT, MOUTH_RIGHT],
  ]
  for (const [edgeIdx, upperIdx, mouthIdx] of sides) {
    const start = lerp(px(edgeIdx), px(upperIdx), plan.cheekLift)
    const end = lerp(start, px(mouthIdx), plan.cheekReach)
    const grad = cctx.createLinearGradient(start.x, start.y, end.x, end.y)
    grad.addColorStop(0, color)
    grad.addColorStop(1, transparent(color))
    cctx.strokeStyle = grad
    cctx.lineWidth = faceWidth * 0.06
    strokeThrough(cctx, [start, end])
  }

  // 2. Jaw
  if (plan.jaw === 'corners') {
    for (const i of JAW_CORNERS) softSpot(cctx, px(i), faceWidth * 0.08, color)
  } else {
    cctx.strokeStyle = color
    cctx.globalAlpha = plan.jaw === 'full' ? 1 : 0.5
    cctx.lineWidth = faceWidth * 0.04
    strokeThrough(cctx, JAWLINE.map(px))
    cctx.globalAlpha = 1
  }

  // 3. Temples
  if (plan.temples) {
    for (const i of TEMPLES) softSpot(cctx, px(i), faceWidth * 0.08, color)
  }

  // 4. Hairline: nidhar ko mathi (lamo face lai chhoto dekhauna)
  if (plan.hairline) {
    const hairline = {
      x: top.x + upX * faceWidth * 0.05,
      y: top.y + upY * faceWidth * 0.05,
    }
    softSpot(cctx, hairline, faceWidth * 0.18, color)
  }

  // 5. Naak ko dubai side
  const bridge = NOSE_BRIDGE.map(px)
  const bTop = bridge[0]
  const bBottom = bridge[bridge.length - 1]
  const bLen = dist(bTop, bBottom)
  const nx = -(bBottom.y - bTop.y) / bLen
  const ny = (bBottom.x - bTop.x) / bLen
  const offset = faceWidth * 0.035
  cctx.strokeStyle = color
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
  shape: FaceShape = 'oval',
) {
  const plan = SCULPT_PLANS[shape]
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

  // 3. Cupid's bow
  const bow = px(CUPIDS_BOW)
  softSpot(gctx, { x: bow.x, y: bow.y - faceWidth * 0.012 }, faceWidth * 0.025, color)

  // 4. Nidhar ra chin ko bich (face lai lamo/balanced dekhauna)
  if (plan.centerHighlight) {
    softSpot(gctx, lerp(px(GLABELLA), px(FOREHEAD_TOP), 0.5), faceWidth * 0.06, color)
    softSpot(gctx, lerp(px(LOWER_LIP_BOTTOM), px(CHIN), 0.5), faceWidth * 0.04, color)
  }

  gctx.restore()
}

export function applyHighlight(
  ctx: CanvasRenderingContext2D,
  highlightLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  ctx.globalCompositeOperation = 'soft-light'
  ctx.globalAlpha = intensity
  ctx.drawImage(highlightLayer, 0, 0)
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = intensity * 0.3
  ctx.drawImage(highlightLayer, 0, 0)
  ctx.restore()
}