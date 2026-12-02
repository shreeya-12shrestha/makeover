import { useState } from 'react'
import { HAIR_SHADES } from './makeup/hair'
import { classifySkin } from './analysis/tone'
import { recommendLook } from './analysis/recommend'
import { classifyFaceShape, type FaceShape, type FaceMeasure } from './analysis/faceShape'
import { lipOverline, type LipMeasure, type LipOverline } from './analysis/lipShape'
import { summarizeScan, type Scan, type RGB } from './engine/scan'
import type { Look } from './engine/renderLook'
import { useMakeupEngine } from './engine/useMakeupEngine'
import { ShadePicker } from './components/ShadePicker'
import { AnalysisPanel } from './components/AnalysisPanel'
import { saveSnapshot } from './engine/snapshot'
import './App.css'

// ===== Analysis settings (tune garna yaha matra pherne) =====
const SCAN_FRAMES = 30 // kati frames ko average line (~1 second)
const MIN_FACE_FRAMES = 10 // yati frames ma pani face bhetiyena bhane result nadine
const MIN_ROOM_LIGHT = 60 // room ko ujyalo (0-255) yo bhanda kam: andhyaro
const MAX_ROOM_LIGHT = 210 // yo bhanda badi: dherai chamkilo

const NO_OVERLINE: LipOverline = { upper: 0, lower: 0 }

type Tab = 'face' | 'eyes' | 'lips' | 'hair'
const TABS: { id: Tab; label: string }[] = [
  { id: 'face', label: 'Face' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'lips', label: 'Lips' },
  { id: 'hair', label: 'Hair' },
]

function App() {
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

  // ===== UI state =====
  const [showBefore, setShowBefore] = useState(false)
  const [tab, setTab] = useState<Tab>('face')

  // ===== Look: ahile lagayeko sabai makeup =====
  const look: Look = {
    enabled: !showBefore,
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

  // ===== Scan sakiyepachi: check garne, ani thik bhaye AI le look choose garne =====
  const handleScanDone = (scan: Scan, roomLight: number) => {
    setAnalyzing(false)

    if (scan.count < MIN_FACE_FRAMES) {
      setNotice('Face ramrari dekhiyena. Camera tira seedha herera feri try gara.')
      return
    }
    if (roomLight < MIN_ROOM_LIGHT) {
      setNotice('Room andhyaro cha. Jhyal ya ujyalo tira pharkera feri Analyze gara.')
      return
    }
    if (roomLight > MAX_ROOM_LIGHT) {
      setNotice('Light dherai chamkilo cha. Ali chhaya tira gayera feri Analyze gara.')
      return
    }

    const { skin: measured, face: fMeasure, lips: lMeasure } = summarizeScan(scan)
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

  const { videoRef, canvasRef, status, error, startScan } = useMakeupEngine(look, handleScanDone)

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

              {rec && (
          <div className="preview-actions">
            <button
              className="compare-btn"
              onPointerDown={() => setShowBefore(true)}
              onPointerUp={() => setShowBefore(false)}
              onPointerLeave={() => setShowBefore(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {showBefore ? 'Before: makeup bina' : 'Thichi rakha: before herna'}
            </button>
            <button
              className="compare-btn"
              onClick={() => {
                if (canvasRef.current) saveSnapshot(canvasRef.current)
              }}
            >
              Save / Share
            </button>
          </div>
        )}

      <AnalysisPanel
        analyzing={analyzing}
        notice={notice}
        skin={skin}
        faceShape={faceShape}
        faceMeasure={faceMeasure}
        lipMeasure={lipMeasure}
        reason={rec?.reason ?? null}
        onAnalyze={() => {
          startScan(SCAN_FRAMES)
          setAnalyzing(true)
          setNotice('')
        }}
      />

      {rec && (
        <section className="studio">
          <nav className="tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={`tab ${tab === t.id ? 'active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {tab === 'face' && (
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
            </>
          )}

          {tab === 'eyes' && (
            <>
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
            </>
          )}

          {tab === 'lips' && (
            <>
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

          {tab === 'hair' && (
            <ShadePicker
              title="Hair colour (beta)"
              shades={HAIR_SHADES}
              selected={hairShade}
              onSelect={setHairShade}
              intensity={hairIntensity}
              onIntensityChange={setHairIntensity}
            />
          )}
        </section>
      )}
    </div>
  )
}

export default App