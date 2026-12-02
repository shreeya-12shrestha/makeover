// Screen ma dekheko jastai (mirror gareko) photo banaune
function mirroredCopy(canvas: HTMLCanvasElement) {
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  const ctx = out.getContext('2d')
  if (!ctx) return null
  ctx.translate(out.width, 0)
  ctx.scale(-1, 1)
  ctx.drawImage(canvas, 0, 0)
  return out
}

// Phone ma share menu, laptop ma download
export function saveSnapshot(canvas: HTMLCanvasElement, fileName = 'makeover.png') {
  const out = mirroredCopy(canvas)
  if (!out) return

  out.toBlob(async (blob) => {
    if (!blob) return
    const file = new File([blob], fileName, { type: 'image/png' })

    // 1. Share garna milne device (dherai jaso phone)
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Mero makeover look' })
        return
      } catch {
        // User le share cancel garyo bhane kei nagarne
        return
      }
    }

    // 2. Natra download
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }, 'image/png')
}