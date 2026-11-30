import { sampleSkinColor } from '../analysis/skin'
import { measureFace, type FaceMeasure } from '../analysis/faceShape'
import { measureLips, type LipMeasure } from '../analysis/lipShape'
import type { Point } from '../makeup/geometry'

export type RGB = { r: number; g: number; b: number }

// Scan: dherai frames samma chhala, face ra oth ko naap jodne
export type Scan = {
  framesLeft: number
  count: number
  r: number
  g: number
  b: number
  lengthRatio: number
  jawRatio: number
  foreheadJawRatio: number
  lipFullness: number
  lipUpperLower: number
  lipAsymmetry: number
}

export const newScan = (frames = 0): Scan => ({
  framesLeft: frames,
  count: 0,
  r: 0,
  g: 0,
  b: 0,
  lengthRatio: 0,
  jawRatio: 0,
  foreheadJawRatio: 0,
  lipFullness: 0,
  lipUpperLower: 0,
  lipAsymmetry: 0,
})

// Euta frame ko naap scan ma jodne
export function addFrame(
  scan: Scan,
  ctx: CanvasRenderingContext2D,
  face: Point[],
  w: number,
  h: number,
) {
  const skin = sampleSkinColor(ctx, face, w, h)
  scan.r += skin.r
  scan.g += skin.g
  scan.b += skin.b

  const fm = measureFace(face, w, h)
  scan.lengthRatio += fm.lengthRatio
  scan.jawRatio += fm.jawRatio
  scan.foreheadJawRatio += fm.foreheadJawRatio

  const lp = measureLips(face, w, h)
  scan.lipFullness += lp.fullness
  scan.lipUpperLower += lp.upperLowerRatio
  scan.lipAsymmetry += lp.asymmetry

  scan.count++
}

export type ScanResult = { skin: RGB; face: FaceMeasure; lips: LipMeasure }

// Sabai frames ko average
export function summarizeScan(scan: Scan): ScanResult {
  const n = scan.count
  return {
    skin: {
      r: Math.round(scan.r / n),
      g: Math.round(scan.g / n),
      b: Math.round(scan.b / n),
    },
    face: {
      lengthRatio: scan.lengthRatio / n,
      jawRatio: scan.jawRatio / n,
      foreheadJawRatio: scan.foreheadJawRatio / n,
    },
    lips: {
      fullness: scan.lipFullness / n,
      upperLowerRatio: scan.lipUpperLower / n,
      asymmetry: scan.lipAsymmetry / n,
    },
  }
}