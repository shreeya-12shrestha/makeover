import { classifySkin } from '../analysis/tone'
import type { FaceShape, FaceMeasure } from '../analysis/faceShape'
import { lipOverline, type LipMeasure, type LipOverline } from '../analysis/lipShape'
import type { RGB } from '../engine/scan'

type AnalysisPanelProps = {
  analyzing: boolean
  notice: string
  skin: RGB | null
  faceShape: FaceShape | null
  faceMeasure: FaceMeasure | null
  lipMeasure: LipMeasure | null
  reason: string | null
  onAnalyze: () => void
}

function describeLips(o: LipOverline) {
  if (o.upper > 0 && o.lower > 0) return 'patlo (dubai oth overline)'
  if (o.upper > 0) return 'mathi ko oth patlo (mathi overline)'
  return 'balanced'
}

export function AnalysisPanel({
  analyzing,
  notice,
  skin,
  faceShape,
  faceMeasure,
  lipMeasure,
  reason,
  onAnalyze,
}: AnalysisPanelProps) {
  const skinInfo = skin ? classifySkin(skin) : null

  return (
    <section className="controls">
      <h2>AI Analysis</h2>
      <button className="analyze-btn" disabled={analyzing} onClick={onAnalyze}>
        {analyzing ? 'Analyzing... sthir basa' : skin ? 'Analyze again' : 'Analyze my face'}
      </button>

      {notice && <p className="notice">{notice}</p>}

      {skin && skinInfo && (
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
          {reason && <p className="skin-reason">{reason}</p>}
        </>
      )}
    </section>
  )
}