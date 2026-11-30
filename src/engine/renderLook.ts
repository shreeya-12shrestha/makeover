import type { ImageSegmenter } from '@mediapipe/tasks-vision'
import type { Point } from '../makeup/geometry'
import type { FaceShape } from '../analysis/faceShape'
import type { LipOverline } from '../analysis/lipShape'
import { createLayer } from '../makeup/layer'
import { paintLipMask, applyLipstick } from '../makeup/lips'
import { paintBlushMask, applyBlush } from '../makeup/blush'
import { paintEyeshadowMask, applyEyeshadow } from '../makeup/eyeshadow'
import { paintEyelinerMask, applyEyeliner } from '../makeup/eyeliner'
import {
  paintContourMask,
  applyContour,
  paintHighlightMask,
  applyHighlight,
} from '../makeup/sculpt'
import { HAIR_CATEGORY, paintHairMask, applyHairColor } from '../makeup/hair'

// Ahile lagayeko sabai makeup ko settings
export type Look = {
  enabled: boolean // false bhaye makeup lagaudaina (before/after compare)
  shape: FaceShape
  contourColor: string
  contourIntensity: number
  highlightColor: string
  highlightIntensity: number
  blushColor: string
  blushIntensity: number
  eyeColor: string
  eyeIntensity: number
  linerColor: string
  linerIntensity: number
  linerWing: boolean
  lipColor: string
  lipIntensity: number
  lipOverline: LipOverline
  lipLiner: boolean
  hairColor: string
  hairIntensity: number
}

type Layer = ReturnType<typeof createLayer>

export type Layers = {
  hair: Layer
  contour: Layer
  blush: Layer
  highlight: Layer
  eye: Layer
  liner: Layer
  lip: Layer
}

export function createLayers(w: number, h: number): Layers {
  return {
    hair: createLayer(w, h),
    contour: createLayer(w, h),
    blush: createLayer(w, h),
    highlight: createLayer(w, h),
    eye: createLayer(w, h),
    liner: createLayer(w, h),
    lip: createLayer(w, h),
  }
}

// Euta frame ma pura look lagaune, real makeup ko kram anusar
export function renderLook(
  ctx: CanvasRenderingContext2D,
  layers: Layers,
  faces: Point[][],
  look: Look,
  hair: { segmenter: ImageSegmenter; video: HTMLVideoElement },
) {
  if (!look.enabled) return
  const W = ctx.canvas.width
  const H = ctx.canvas.height

  // Har makeup ko pattern: layer safa garne -> har face ma paint -> main canvas ma apply
  const step = (
    layer: Layer,
    paint: (lctx: CanvasRenderingContext2D, face: Point[]) => void,
    apply: (layerCanvas: HTMLCanvasElement) => void,
  ) => {
    layer.ctx.clearRect(0, 0, W, H)
    for (const face of faces) paint(layer.ctx, face)
    apply(layer.canvas)
  }

  // 1. Kapal (segmentation, landmarks haina)
  if (look.hairColor) {
    hair.segmenter.segmentForVideo(hair.video, performance.now(), (res) => {
      const mask = res.confidenceMasks?.[HAIR_CATEGORY]
      if (!mask) return
      paintHairMask(layers.hair.ctx, mask.getAsFloat32Array(), mask.width, mask.height, look.hairColor)
    })
    applyHairColor(ctx, layers.hair.canvas, look.hairIntensity)
  }

  // 2. Contour
  if (look.contourColor) {
    step(
      layers.contour,
      (c, f) => paintContourMask(c, f, W, H, look.contourColor, look.shape),
      (l) => applyContour(ctx, l, look.contourIntensity),
    )
  }

  // 3. Blush
  if (look.blushColor) {
    step(
      layers.blush,
      (c, f) => paintBlushMask(c, f, W, H, look.blushColor, look.shape),
      (l) => applyBlush(ctx, l, look.blushIntensity),
    )
  }

  // 4. Highlight
  if (look.highlightColor) {
    step(
      layers.highlight,
      (c, f) => paintHighlightMask(c, f, W, H, look.highlightColor, look.shape),
      (l) => applyHighlight(ctx, l, look.highlightIntensity),
    )
  }

  // 5. Eyeshadow
  if (look.eyeColor) {
    step(
      layers.eye,
      (c, f) => paintEyeshadowMask(c, f, W, H, look.eyeColor),
      (l) => applyEyeshadow(ctx, l, look.eyeIntensity),
    )
  }

  // 6. Eyeliner
  if (look.linerColor) {
    step(
      layers.liner,
      (c, f) => paintEyelinerMask(c, f, W, H, look.linerColor, look.linerWing),
      (l) => applyEyeliner(ctx, l, look.linerIntensity),
    )
  }

  // 7. Lipstick + liner + overline
  if (look.lipColor) {
    step(
      layers.lip,
      (c, f) => paintLipMask(c, f, W, H, look.lipColor, look.lipOverline, look.lipLiner),
      (l) => applyLipstick(ctx, l, look.lipIntensity),
    )
  }
}