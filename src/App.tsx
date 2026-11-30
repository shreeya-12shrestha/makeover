import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'
import { paintLipMask, applyLipstick } from './makeup/lips'
import { paintBlushMask, applyBlush } from './makeup/blush'
import { paintEyeshadowMask, applyEyeshadow } from './makeup/eyeshadow'
import { paintEyelinerMask, applyEyeliner } from './makeup/eyeliner'
import {
  paintContourMask,
  applyContour,
  paintHighlightMask,
  applyHighlight,
} from './makeup/sculpt'
import { HAIR_CATEGORY, HAIR_SHADES, paintHairMask, applyHairColor } from './makeup/hair'
import { createLayer } from './makeup/layer'
import { sampleSkinColor } from './analysis/skin'
import { classifySkin } from './analysis/tone'
import { recommendLook } from './analysis/recommend'
import { measureRoomLight } from './analysis/light'
import {
  measureFace,
  classifyFaceShape,
  type FaceShape,
  type FaceMeasure,
} from './analysis/faceShape'
import {
  measureLips,
  lipOverline,
  type LipMeasure,
  type LipOverline,
} from './analysis/lipShape'
import { ShadePicker } from './components/ShadePicker'
import './App.css'

type RGB = { r: number; g: number; b: number }

// ===== Analysis settings (tune garna yaha matra pherne) =====
const SCAN_FRAMES = 30 // kati frames ko average line (~1 second)
const MIN_FACE_FRAMES = 10 // yati frames ma pani face bhetiyena bhane result nadine
const MIN_ROOM_LIGHT = 60 // room ko ujyalo (0-255) yo bhanda kam: andhyaro
const MAX_ROOM_LIGHT = 210 // yo bhanda badi: dherai chamkilo

const NO_OVERLINE: LipOverline = { upper: 0, lower: 0 }

// Scan: 30 frames samma chhala, face ra oth ko naap jodne
type Scan = {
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
const newScan = (frames = 0): Scan => ({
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

function describeLips(o: LipOverline) {
  if (o.upper > 0 && o.lower > 0) return 'patlo (dubai oth overline)'
  if (o.upper > 0) return 'mathi ko oth patlo (mathi overline)'
  return 'balanced'
}

function App() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('Model load hudai cha...')
  const [error, setError] = useState<string | null>(null)

  // ===== Makeup settings (Analyze nagarunjel khali) =====
  const [contourShade, setContourShade] = useState('')
  const [contourIntensity, setContourIntensity] = useState(0.5)
  const [highlightShade, setHighlightShade] = useState('')
  const [highlightIntensity, setHighlightIntensity] = useState(0.5)
  const [blushShade, setBlushShade] = useState('')
  const [blushIntensity, setBlushIntensity] = useState(0.4)
  const [eyeShade, setEyeShade] = useState('')
  const [eyeIntensity, setEyeIntensity] = useState(0.5)
  const [linerShade, setLinerShade] = useState('')
  const [linerIntensity, setLinerIntensity] = useState(0.7)
  const [linerWing, setLinerWing] = useState(false)
  const [shade, setShade] = useState('')
  const [intensity, setIntensity] = useState(0.6)
  const [lipLinerOn, setLipLinerOn] = useState(true)
  const [overlineOn, setOverlineOn] = useState(true)
  const [hairShade, setHairShade] = useState('')
  const [hairIntensity, setHairIntensity] = useState(0.5)

  // ===== AI analysis =====
  const [skin, setSkin] = useState<RGB | null>(null)
  const [faceShape, setFaceShape] = useState<FaceShape | null>(null)
  const [faceMeasure, setFaceMeasure] = useState<FaceMeasure | null>(null)
  const [lipMeasure, setLipMeasure] = useState<LipMeasure | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [notice, setNotice] = useState('')
  const analyzeRef = useRef<Scan>(newScan())

  // ===== Look: ahile lagayeko sabai makeup, loop le padhne =====
  const look = {
    shape: faceShape ?? 'oval',
    contourColor: contourShade,
    contourIntensity,
    highlightColor: highlightShade,
    highlightIntensity,
    blushColor: blushShade,
    blushIntensity,
    eyeColor: eyeShade,
    eyeIntensity,
    linerColor: linerShade,
    linerIntensity,
    linerWing,
    lipColor: shade,
    lipIntensity: intensity,
    lipOverline: overlineOn && lipMeasure ? lipOverline(lipMeasure) : NO_OVERLINE,
    lipLiner: lipLinerOn,
    hairColor: hairShade,
    hairIntensity,
  }
  const lookRef = useRef(look)
  useEffect(() => {
    lookRef.current = look
  })

  // ===== Camera + models + detection loop (page khulda ekchoti) =====
  useEffect(() => {
    let stream: MediaStream | null = null
    let landmarker: FaceLandmarker | null = null
    let segmenter: ImageSegmenter | null = null
    let rafId = 0
    let cancelled = false

    function stopAll() {
      cancelAnimationFrame(rafId)
      stream?.getTracks().forEach((t) => t.stop())
      stream = null
      landmarker?.close()
      landmarker = null
      segmenter?.close()
      segmenter = null
    }

    async function start() {
      try {
        // 1. Engine ra face model load garne
        const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm')
        const lm = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/face_landmarker.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
        })
        landmarker = lm
        if (cancelled) { stopAll(); return }

        // 1b. Kapal chhuttaune model load garne
        const seg = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: '/models/selfie_multiclass.tflite',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
        segmenter = seg
        if (cancelled) { stopAll(); return }

        // 2. Camera kholne
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        })
        if (cancelled) { stopAll(); return }

        const video = videoRef.current
        const canvas = canvasRef.current
        if (!video || !canvas) return
        video.srcObject = stream
        await video.play()
        if (cancelled) { stopAll(); return }

        // 3. Canvas lai video jattikai size dine
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return

        // Har makeup ko lagi screen ma nadekhine chuttai layer
        const W = canvas.width
        const H = canvas.height
        const { canvas: contourLayer, ctx: cctx } = createLayer(W, H)
        const { canvas: highlightLayer, ctx: gctx } = createLayer(W, H)
        const { canvas: blushLayer, ctx: bctx } = createLayer(W, H)
        const { canvas: eyeLayer, ctx: ectx } = createLayer(W, H)
        const { canvas: linerLayer, ctx: nctx } = createLayer(W, H)
        const { canvas: lipLayer, ctx: lctx } = createLayer(W, H)
        const { canvas: hairLayer, ctx: hctx } = createLayer(W, H)
        // Room ko light napne sano layer (sano bhaye pugcha, chito huncha)
        const { ctx: tctx } = createLayer(32, 24)

        // Scan sakiyepachi: check garne, ani thik bhaye AI le look choose garne
        const finishScan = (scan: Scan) => {
          setAnalyzing(false)

          if (scan.count < MIN_FACE_FRAMES) {
            setNotice('Face ramrari dekhiyena. Camera tira seedha herera feri try gara.')
            return
          }

          const roomLight = measureRoomLight(tctx, video)
          if (roomLight < MIN_ROOM_LIGHT) {
            setNotice('Room andhyaro cha. Jhyal ya ujyalo tira pharkera feri Analyze gara.')
            return
          }
          if (roomLight > MAX_ROOM_LIGHT) {
            setNotice('Light dherai chamkilo cha. Ali chhaya tira gayera feri Analyze gara.')
            return
          }

          const n = scan.count
          const measured = {
            r: Math.round(scan.r / n),
            g: Math.round(scan.g / n),
            b: Math.round(scan.b / n),
          }
          const fMeasure: FaceMeasure = {
            lengthRatio: scan.lengthRatio / n,
            jawRatio: scan.jawRatio / n,
            foreheadJawRatio: scan.foreheadJawRatio / n,
          }
          const lMeasure: LipMeasure = {
            fullness: scan.lipFullness / n,
            upperLowerRatio: scan.lipUpperLower / n,
            asymmetry: scan.lipAsymmetry / n,
          }

          const info = classifySkin(measured)
          const rec = recommendLook(info.depth, info.undertone)
          setNotice('')
          setSkin(measured)
          setFaceMeasure(fMeasure)
          setFaceShape(classifyFaceShape(fMeasure))
          setLipMeasure(lMeasure)
          setContourShade(rec.contour[0].color)
          setHighlightShade(rec.highlight[0].color)
          setBlushShade(rec.blush[0].color)
          setEyeShade(rec.eyeshadow[0].color)
          setLinerShade(rec.eyeliner[0].color)
          setShade(rec.lips[0].color)
        }

        setStatus('')

        // 4. Har naya frame: camera frame, analysis, ani makeup
        let lastTime = -1
        const loop = () => {
          if (cancelled) return
          if (video.currentTime !== lastTime) {
            lastTime = video.currentTime
            const result = lm.detectForVideo(video, performance.now())
            const faces = result.faceLandmarks

            // Camera ko frame
            ctx.drawImage(video, 0, 0, W, H)

            // Analyze: makeup lagaunu aghi, 30 frames samma napne
            const firstFace = faces[0]
            const scan = analyzeRef.current
            if (scan.framesLeft > 0) {
              if (firstFace) {
                const m = sampleSkinColor(ctx, firstFace, W, H)
                scan.r += m.r
                scan.g += m.g
                scan.b += m.b
                const fm = measureFace(firstFace, W, H)
                scan.lengthRatio += fm.lengthRatio
                scan.jawRatio += fm.jawRatio
                scan.foreheadJawRatio += fm.foreheadJawRatio
                const lp = measureLips(firstFace, W, H)
                scan.lipFullness += lp.fullness
                scan.lipUpperLower += lp.upperLowerRatio
                scan.lipAsymmetry += lp.asymmetry
                scan.count++
              }
              scan.framesLeft--
              if (scan.framesLeft === 0) finishScan(scan)
            }

            const lk = lookRef.current

            // 1. Kapal: hair colour chhaneko bela matra segmentation chalaune
            if (lk.hairColor) {
              seg.segmentForVideo(video, performance.now(), (segResult) => {
                const hairMask = segResult.confidenceMasks?.[HAIR_CATEGORY]
                if (!hairMask) return
                paintHairMask(
                  hctx,
                  hairMask.getAsFloat32Array(),
                  hairMask.width,
                  hairMask.height,
                  lk.hairColor,
                )
              })
              applyHairColor(ctx, hairLayer, lk.hairIntensity)
            }

            // 2. Contour (shadow)
            if (lk.contourColor) {
              cctx.clearRect(0, 0, W, H)
              for (const face of faces) {
                paintContourMask(cctx, face, W, H, lk.contourColor, lk.shape)
              }
              applyContour(ctx, contourLayer, lk.contourIntensity)
            }

            // 3. Blush
            if (lk.blushColor) {
              bctx.clearRect(0, 0, W, H)
              for (const face of faces) {
                paintBlushMask(bctx, face, W, H, lk.blushColor, lk.shape)
              }
              applyBlush(ctx, blushLayer, lk.blushIntensity)
            }

            // 4. Highlight (light), blush ko mathi
            if (lk.highlightColor) {
              gctx.clearRect(0, 0, W, H)
              for (const face of faces) {
                paintHighlightMask(gctx, face, W, H, lk.highlightColor, lk.shape)
              }
              applyHighlight(ctx, highlightLayer, lk.highlightIntensity)
            }

            // 5. Eyeshadow
            if (lk.eyeColor) {
              ectx.clearRect(0, 0, W, H)
              for (const face of faces) paintEyeshadowMask(ectx, face, W, H, lk.eyeColor)
              applyEyeshadow(ctx, eyeLayer, lk.eyeIntensity)
            }

            // 6. Eyeliner
            if (lk.linerColor) {
              nctx.clearRect(0, 0, W, H)
              for (const face of faces) {
                paintEyelinerMask(nctx, face, W, H, lk.linerColor, lk.linerWing)
              }
              applyEyeliner(ctx, linerLayer, lk.linerIntensity)
            }

            // 7. Lipstick + lip liner + overline
            if (lk.lipColor) {
              lctx.clearRect(0, 0, W, H)
              for (const face of faces) {
                paintLipMask(lctx, face, W, H, lk.lipColor, lk.lipOverline, lk.lipLiner)
              }
              applyLipstick(ctx, lipLayer, lk.lipIntensity)
            }
          }
          rafId = requestAnimationFrame(loop)
        }
        loop()
      } catch (err) {
        if (!cancelled) setError((err as Error).message)
      }
    }

    start()

    return () => {
      cancelled = true
      stopAll()
    }
  }, [])

  // ===== UI =====
  const skinInfo = skin ? classifySkin(skin) : null
  const rec = skinInfo ? recommendLook(skinInfo.depth, skinInfo.undertone) : null

  return (
    <div className="app">
      <h1>Makeover</h1>
      {status && <p>{status}</p>}
      {error && <p className="error">Error: {error}</p>}

      <div className="stage">
        <video ref={videoRef} autoPlay playsInline muted className="camera" />
        <canvas ref={canvasRef} className="overlay" />
      </div>

      <section className="controls">
        <h2>AI Analysis</h2>
        <button
          className="analyze-btn"
          disabled={analyzing}
          onClick={() => {
            analyzeRef.current = newScan(SCAN_FRAMES)
            setAnalyzing(true)
            setNotice('')
          }}
        >
          {analyzing ? 'Analyzing... sthir basa' : skin ? 'Analyze again' : 'Analyze my face'}
        </button>

        {notice && <p className="notice">{notice}</p>}

        {skin && skinInfo && rec && (
          <>
            <div className="skin-result">
              <span
                className="skin-swatch"
                style={{ background: `rgb(${skin.r}, ${skin.g}, ${skin.b})` }}
              />
              <div>
                <div>Depth: <b>{skinInfo.depth}</b></div>
                <div>Undertone: <b>{skinInfo.undertone}</b></div>
                <div className="skin-numbers">
                  ITA {skinInfo.ita.toFixed(1)}° · Hue {skinInfo.hue.toFixed(1)}°
                </div>

                {faceShape && faceMeasure && (
                  <>
                    <div>Face shape: <b>{faceShape}</b></div>
                    <div className="skin-numbers">
                      L/W {faceMeasure.lengthRatio.toFixed(2)} · Jaw{' '}
                      {faceMeasure.jawRatio.toFixed(2)} · F/J{' '}
                      {faceMeasure.foreheadJawRatio.toFixed(2)}
                    </div>
                  </>
                )}

                {lipMeasure && (
                  <>
                    <div>Lips: <b>{describeLips(lipOverline(lipMeasure))}</b></div>
                    <div className="skin-numbers">
                      Fullness {lipMeasure.fullness.toFixed(2)} · Up/Low{' '}
                      {lipMeasure.upperLowerRatio.toFixed(2)} · Tilt{' '}
                      {lipMeasure.asymmetry.toFixed(1)}°
                    </div>
                  </>
                )}
              </div>
            </div>
            <p className="skin-reason">{rec.reason}</p>
          </>
        )}
      </section>

      {rec && (
        <>
          <ShadePicker
            title="Contour"
            shades={rec.contour}
            selected={contourShade}
            onSelect={setContourShade}
            intensity={contourIntensity}
            onIntensityChange={setContourIntensity}
          />

          <ShadePicker
            title="Highlight"
            shades={rec.highlight}
            selected={highlightShade}
            onSelect={setHighlightShade}
            intensity={highlightIntensity}
            onIntensityChange={setHighlightIntensity}
          />

          <ShadePicker
            title="Blush"
            shades={rec.blush}
            selected={blushShade}
            onSelect={setBlushShade}
            intensity={blushIntensity}
            onIntensityChange={setBlushIntensity}
          />

          <ShadePicker
            title="Eyeshadow"
            shades={rec.eyeshadow}
            selected={eyeShade}
            onSelect={setEyeShade}
            intensity={eyeIntensity}
            onIntensityChange={setEyeIntensity}
          />

          <ShadePicker
            title="Eyeliner"
            shades={rec.eyeliner}
            selected={linerShade}
            onSelect={setLinerShade}
            intensity={linerIntensity}
            onIntensityChange={setLinerIntensity}
          />
          <label className="toggle">
            <input
              type="checkbox"
              checked={linerWing}
              onChange={(e) => setLinerWing(e.target.checked)}
            />
            Winged eyeliner
          </label>

          <ShadePicker
            title="Lipstick"
            shades={rec.lips}
            selected={shade}
            onSelect={setShade}
            intensity={intensity}
            onIntensityChange={setIntensity}
          />
          <label className="toggle">
            <input
              type="checkbox"
              checked={lipLinerOn}
              onChange={(e) => setLipLinerOn(e.target.checked)}
            />
            Lip liner
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={overlineOn}
              onChange={(e) => setOverlineOn(e.target.checked)}
            />
            AI overline (oth ko shape milaune)
          </label>
        </>
      )}

      <ShadePicker
        title="Hair colour (beta)"
        shades={HAIR_SHADES}
        selected={hairShade}
        onSelect={setHairShade}
        intensity={hairIntensity}
        onIntensityChange={setHairIntensity}
      />
    </div>
  )
}

export default App