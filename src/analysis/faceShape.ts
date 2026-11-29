import type { Point } from '../makeup/geometry'

export type FaceShape = 'oval' | 'round' | 'square' | 'heart' | 'long'

// Naap lina face ka points (dubai side ka jodi)
const FOREHEAD_TOP = 10
const CHIN = 152
const FOREHEAD_LEFT = 54
const FOREHEAD_RIGHT = 284
const CHEEK_LEFT = 234
const CHEEK_RIGHT = 454
const JAW_LEFT = 172
const JAW_RIGHT = 397

// Shape decide garne thresholds (real faces ma test garera tune garne)
const LONG_RATIO = 1.45 // length / cheek width yo bhanda badi: long
const SQUARE_JAW = 0.9 // jaw / cheek width yo bhanda badi: square
const ROUND_RATIO = 1.2 // length / cheek width yo bhanda kam: round
const HEART_RATIO = 1.15 // forehead / jaw yo bhanda badi: heart

export type FaceMeasure = {
  lengthRatio: number // length / cheekbone width
  jawRatio: number // jaw / cheekbone width
  foreheadJawRatio: number // forehead / jaw
}

export function measureFace(face: Point[], w: number, h: number): FaceMeasure {
  // Normalized (0-1) haina, pixel ma napne. Natra camera ko chaudai-uchai pharak bhaye naap bigrinchha.
  const px = (i: number) => ({ x: face[i].x * w, y: face[i].y * h })
  const dist = (a: number, b: number) => {
    const p = px(a)
    const q = px(b)
    return Math.hypot(q.x - p.x, q.y - p.y)
  }

  const length = dist(FOREHEAD_TOP, CHIN)
  const forehead = dist(FOREHEAD_LEFT, FOREHEAD_RIGHT)
  const cheek = dist(CHEEK_LEFT, CHEEK_RIGHT)
  const jaw = dist(JAW_LEFT, JAW_RIGHT)

  return {
    lengthRatio: length / cheek,
    jawRatio: jaw / cheek,
    foreheadJawRatio: forehead / jaw,
  }
}

export function classifyFaceShape(m: FaceMeasure): FaceShape {
  if (m.lengthRatio >= LONG_RATIO) return 'long'
  if (m.jawRatio >= SQUARE_JAW) return 'square'
  if (m.lengthRatio <= ROUND_RATIO) return 'round'
  if (m.foreheadJawRatio >= HEART_RATIO) return 'heart'
  return 'oval'
}