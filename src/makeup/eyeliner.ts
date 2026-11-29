import type { Point } from './geometry'

// Mathi ko parela (lash line): bahira ko kinara bata bhitra ko kinara samma
const RIGHT_LASH_LINE = [33, 246, 161, 160, 159, 158, 157, 173, 133]
const LEFT_LASH_LINE = [263, 466, 388, 387, 386, 385, 384, 398, 362]
// Face ko chaudai ra mathi tira ko direction lina
const FACE_LEFT = 234
const FACE_RIGHT = 454
const CHIN = 152
const FOREHEAD = 10

export const EYELINER_SHADES = [
  { name: 'Black', color: '#111111' },
  { name: 'Brown', color: '#3b2418' },
  { name: 'Navy', color: '#1b2440' },
  { name: 'Plum', color: '#3a1830' },
]

type XY = { x: number; y: number }

// Points haru bata smooth curve banaune (tukra-tukra ko jod nadekhine gari)
function smoothPath(ctx: CanvasRenderingContext2D, pts: XY[]) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2
    const midY = (pts[i].y + pts[i + 1].y) / 2
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY)
  }
  const last = pts[pts.length - 1]
  ctx.lineTo(last.x, last.y)
}

export function paintEyelinerMask(
  lctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
  color: string,
  wing: boolean,
) {
  const px = (i: number) => ({ x: face[i].x * w, y: face[i].y * h })

  // Line ko motai face ko size anusar
  const left = px(FACE_LEFT)
  const right = px(FACE_RIGHT)
  const thickness = Math.hypot(right.x - left.x, right.y - left.y) * 0.005

  // Face ko "mathi" direction: chin bata nidhar tira
  const chin = px(CHIN)
  const top = px(FOREHEAD)
  const upLen = Math.hypot(top.x - chin.x, top.y - chin.y)
  const upX = (top.x - chin.x) / upLen
  const upY = (top.y - chin.y) / upLen

  lctx.save()
  lctx.strokeStyle = color
  lctx.fillStyle = color
  lctx.lineCap = 'round'
  lctx.lineJoin = 'round'
  lctx.filter = 'blur(1.2px)'

  for (const line of [RIGHT_LASH_LINE, LEFT_LASH_LINE]) {
    // Line lai ali mathi (lid tira) sarne, aankha bhitra napasos bhanera
    const pts = line.map(px).map((p) => ({
      x: p.x + upX * thickness * 0.6,
      y: p.y + upY * thickness * 0.6,
    }))
    const n = pts.length

    // Taper: pura line patlo, bahira ko 2/3 alik motoo, bahira ko 1/3 sabai bhanda motoo
    lctx.lineWidth = thickness * 0.6
    smoothPath(lctx, pts)
    lctx.stroke()

    lctx.lineWidth = thickness
    smoothPath(lctx, pts.slice(0, Math.ceil(n * 0.66)))
    lctx.stroke()

    lctx.lineWidth = thickness * 1.3
    smoothPath(lctx, pts.slice(0, Math.ceil(n * 0.33)))
    lctx.stroke()

    if (wing) {
      // Aankha ko direction (bhitra bata bahira tira)
      const outer = pts[0]
      const inner = pts[n - 1]
      const eyeLen = Math.hypot(outer.x - inner.x, outer.y - inner.y)
      const ux = (outer.x - inner.x) / eyeLen
      const uy = (outer.y - inner.y) / eyeLen

      // Wing ko tuppo: bahira tira ra ali mathi tira
      const wingLen = eyeLen * 0.3
      const tip = {
        x: outer.x + ux * wingLen + upX * wingLen * 0.55,
        y: outer.y + uy * wingLen + upY * wingLen * 0.55,
      }

      lctx.beginPath()
      lctx.moveTo(pts[2].x, pts[2].y)
      lctx.lineTo(tip.x, tip.y)
      lctx.lineTo(outer.x, outer.y)
      lctx.closePath()
      lctx.fill()
    }
  }

  lctx.restore()
}

export function applyEyeliner(
  ctx: CanvasRenderingContext2D,
  linerLayer: HTMLCanvasElement,
  intensity: number,
) {
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.globalAlpha = intensity
  ctx.drawImage(linerLayer, 0, 0)
  ctx.restore()
}