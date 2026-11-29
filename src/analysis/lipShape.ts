import type { Point } from '../makeup/geometry'

// Oth napne points
const UPPER_LIP_TOP = 0 // mathi ko oth ko mathi ko edge (bich)
const UPPER_LIP_INNER = 13 // mathi ko oth ko bhitri edge
const LOWER_LIP_INNER = 14 // tala ko oth ko bhitri edge
const LOWER_LIP_BOTTOM = 17 // tala ko oth ko tala ko edge
const MOUTH_LEFT = 61
const MOUTH_RIGHT = 291
const EYE_LEFT = 33
const EYE_RIGHT = 263

// Thresholds (real faces ma tune garne)
const THIN_LIPS = 0.28 // fullness yo bhanda kam: patlo oth
const THIN_UPPER = 0.6 // mathi/tala ratio yo bhanda kam: mathi ko oth patlo

export type LipMeasure = {
  fullness: number // (mathi + tala oth ko motai) / mukh ko chaudai
  upperLowerRatio: number // mathi ko oth / tala ko oth
  asymmetry: number // mukh ko kuna haru kati tedho (degree), tauko ko tedho-pan hatayera
}

export type LipOverline = { upper: number; lower: number }

export function measureLips(face: Point[], w: number, h: number): LipMeasure {
  const px = (i: number) => ({ x: face[i].x * w, y: face[i].y * h })
  const dist = (a: number, b: number) => {
    const p = px(a)
    const q = px(b)
    return Math.hypot(q.x - p.x, q.y - p.y)
  }
  const angle = (a: number, b: number) => {
    const p = px(a)
    const q = px(b)
    return (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI
  }

  const upper = dist(UPPER_LIP_TOP, UPPER_LIP_INNER)
  const lower = dist(LOWER_LIP_INNER, LOWER_LIP_BOTTOM)
  const width = dist(MOUTH_LEFT, MOUTH_RIGHT)

  return {
    fullness: (upper + lower) / width,
    upperLowerRatio: upper / lower,
    // Mukh ko line ko angle bata aankha ko line ko angle ghatayo bhane tauko tedho bhayeko asar hatchha
    asymmetry: angle(MOUTH_LEFT, MOUTH_RIGHT) - angle(EYE_LEFT, EYE_RIGHT),
  }
}

// Makeup artist ko rule: kun oth kati bahira (overline) korne
export function lipOverline(m: LipMeasure): LipOverline {
  if (m.fullness < THIN_LIPS) return { upper: 0.05, lower: 0.04 }
  if (m.upperLowerRatio < THIN_UPPER) return { upper: 0.05, lower: 0 }
  return { upper: 0, lower: 0 }
}