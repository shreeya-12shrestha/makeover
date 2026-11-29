// '#e8957a' jasto hex colour lai { r, g, b } number ma badalchha
export function hexToRgb(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}
// Colour lai kati gadha banaune (0 = jasta ko testai, 1 = kalo)
export function darken(hex: string, amount: number) {
  const { r, g, b } = hexToRgb(hex)
  const k = 1 - amount
  return `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`
}