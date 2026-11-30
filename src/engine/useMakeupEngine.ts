import { useEffect, useRef, useState } from 'react'
import { FaceLandmarker, FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision'
import { createLayer } from '../makeup/layer'
import { measureRoomLight } from '../analysis/light'
import { newScan, addFrame, type Scan } from './scan'
import { createLayers, renderLook, type Look } from './renderLook'

export type ScanDoneHandler = (scan: Scan, roomLight: number) => void

export function useMakeupEngine(look: Look, onScanDone: ScanDoneHandler) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState('Model load hudai cha...')
  const [error, setError] = useState<string | null>(null)

  // Loop le sadhai latest look ra callback padhos bhanera ref ma (latest ref pattern)
  const lookRef = useRef(look)
  const onScanDoneRef = useRef(onScanDone)
  useEffect(() => {
    lookRef.current = look
    onScanDoneRef.current = onScanDone
  })

  // Scan suru garne: kati frames samma napne
  const scanRef = useRef<Scan>(newScan())
  const startScan = (frames: number) => {
    scanRef.current = newScan(frames)
  }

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
        // 1. Engine ra face model
        const vision = await FilesetResolver.forVisionTasks('/mediapipe-wasm')
        const lm = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'GPU' },
          runningMode: 'VIDEO',
          numFaces: 1,
        })
        landmarker = lm
        if (cancelled) { stopAll(); return }

        // 1b. Kapal ko model
        const seg = await ImageSegmenter.createFromOptions(vision, {
          baseOptions: { modelAssetPath: '/models/selfie_multiclass.tflite', delegate: 'GPU' },
          runningMode: 'VIDEO',
          outputCategoryMask: false,
          outputConfidenceMasks: true,
        })
        segmenter = seg
        if (cancelled) { stopAll(); return }

        // 2. Camera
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

        // 3. Canvas ra layers
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const W = canvas.width
        const H = canvas.height
        const layers = createLayers(W, H)
        // Room ko light napne sano layer
        const { ctx: tctx } = createLayer(32, 24)

        setStatus('')

        // 4. Har naya frame
        let lastTime = -1
        const loop = () => {
          if (cancelled) return
          if (video.currentTime !== lastTime) {
            lastTime = video.currentTime
            const faces = lm.detectForVideo(video, performance.now()).faceLandmarks

            // Camera ko frame
            ctx.drawImage(video, 0, 0, W, H)

            // Scan chaliraheko cha bhane: makeup aghi naapne
            const scan = scanRef.current
            if (scan.framesLeft > 0) {
              if (faces[0]) addFrame(scan, ctx, faces[0], W, H)
              scan.framesLeft--
              if (scan.framesLeft === 0) {
                onScanDoneRef.current(scan, measureRoomLight(tctx, video))
              }
            }

            // Makeup
            renderLook(ctx, layers, faces, lookRef.current, { segmenter: seg, video })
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

  return { videoRef, canvasRef, status, error, startScan }
}