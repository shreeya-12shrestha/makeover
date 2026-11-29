import { tracePolygon, type Point } from './geometry'
import { darken } from './color'
import type { LipOverline } from '../analysis/lipShape'

// Lips ka landmark numbers, outline ma kram milayera
// LIPS_OUTER: index 0 = baya kuna (61), index 10 = daya kuna (291)
// 0-10 mathi ko oth, 10-20 tala ko oth
const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146]
const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95]
const UPPER_INNER = 13
const LOWER_INNER = 14
const MOUTH_LEFT = 61
const MOUTH_RIGHT = 291

export const LIP_SHADES = [
  { name: 'None', color: '' },
  { name: 'Nude', color: '#a8645a' },
  { name: 'Pink', color: '#c2456e' },
  { name: 'Coral', color: '#d9573f' },
  { name: 'Red', color: '#b0102a' },
  { name: 'Berry', color: '#7d1f45' },
  { name: 'Maroon', color: '#5c0f1e' },
]

type XY = { x: number; y: number }

const NO_OVERLINE: LipOverline = { upper: 0, lower: 0 }

// Oth ko bahira ko outline, overline anusar ali bahira sareko
function outerLipPoints(face: Point[], w: number, h: number, overline: LipOverline): XY[] {
  // Oth ko kendra: mathi ra tala ko oth ko bhitri edge ko bich
  const c = {
    x: ((face[UPPER_INNER].x + face[LOWER_INNER].x) / 2) * w,
    y: ((face[UPPER_INNER].y + face[LOWER_INNER].y) / 2) * h,
  }
  const half = LIPS_OUTER.length / 2

  return LIPS_OUTER.map((idx, i) => {
    const p = { x: face[idx].x * w, y: face[idx].y * h }
    const isUpper = i <= half
    const t = isUpper ? i / half : (i - half) / half
    // Kuna ma 0, bich ma 1: kuna jaha cha tyahi, bich matra bahira
    const weight = Math.sin(Math.PI * t)
    const amount = (isUpper ? overline.upper : overline.lower) * weight
    return {
      x: c.x + (p.x - c.x) * (1 + amount),
      y: c.y + (p.y - c.y) * (1 + amount),
    }
  })
}

function traceXY(ctx: CanvasRenderingContext2D, pts: XY[]) {
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
  ctx.closePath()
}

export function paintLipMask(
  lctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
  color: string,
  overline: LipOverline = NO_OVERLINE,
  liner = false,
) {
  const outer = outerLipPoints(face, w, h, overline)

  lctx.save()

  // 1. Oth ma colour (mukh ko bhitri khali bhaag chhodera)
  lctx.beginPath()
  traceXY(lctx, outer)
  tracePolygon(lctx, face, LIPS_INNER, w, h)
  lctx.fillStyle = color
  lctx.filter = 'blur(2px)'
  lctx.fill('evenodd')

  // 2. Lip liner: oth ko edge ma ali gadha line
  if (liner) {
    const mouthWidth = Math.hypot(
      (face[MOUTH_RIGHT].x - face[MOUTH_LEFT].x) * w,
      (face[MOUTH_RIGHT].y - face[MOUTH_LEFT].y) * h,
    )
    lctx.beginPath()
    traceXY(lctx, outer)
    lctx.strokeStyle = darken(color, 0.3)
    lctx.lineWidth = mouthWidth * 0.02
    lctx.lineJoin = 'round'
    lctx.filter = 'blur(1px)'
    lctx.stroke()
  }

  lctx.restore()
}

export function applyLipstick(
  ctx: CanvasRenderingContext2D,
  lipLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  // Pass 1: lips ko texture rakhera colour pherne
  ctx.globalCompositeOperation = 'color'
  ctx.globalAlpha = intensity
  ctx.drawImage(lipLayer, 0, 0)
  // Pass 2: halka multiply le depth thapne
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = intensity * 0.35
  ctx.drawImage(lipLayer, 0, 0)
  ctx.restore()
}