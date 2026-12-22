import { useEffect, useState } from 'react'

const cache = new Map<string, Promise<DominantTone | null>>()

const SAMPLE_SIZE = 24

type Bucket = { count: number; r: number; g: number; b: number }

function rgbToHsl(
  r: number,
  g: number,
  b: number,
): { h: number; s: number; l: number } {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4
  return { h: h * 60, s, l }
}

export type DominantTone = {
  /** Dominant color as a CSS color string */
  color: string
  /** Whether the dominant tone is dark (drives the contrast direction) */
  dark: boolean
}

/**
 * Extracts the dominant tone of an image: a 24×24 downsample is clustered
 * into coarse RGB buckets and the most frequent one wins. The color is
 * returned as-is together with its lightness direction so callers can
 * shift it toward the contrasting pole. Results are cached per src.
 */
export function dominantColor(src: string): Promise<DominantTone | null> {
  let promise = cache.get(src)
  if (!promise) {
    promise = new Promise((resolve) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = SAMPLE_SIZE
          canvas.height = SAMPLE_SIZE
          const ctx = canvas.getContext('2d')
          if (!ctx) return resolve(null)
          ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
          const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE)

          const buckets = new Map<number, Bucket>()
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 128) continue
            const r = data[i]
            const g = data[i + 1]
            const b = data[i + 2]
            const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
            const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 }
            bucket.count += 1
            bucket.r += r
            bucket.g += g
            bucket.b += b
            buckets.set(key, bucket)
          }
          if (!buckets.size) return resolve(null)

          let best: Bucket | null = null
          for (const bucket of buckets.values()) {
            if (!best || bucket.count > best.count) best = bucket
          }
          if (!best) return resolve(null)

          const { h, s, l } = rgbToHsl(
            best.r / best.count,
            best.g / best.count,
            best.b / best.count,
          )
          resolve({
            color: `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`,
            dark: l < 0.5,
          })
        } catch {
          resolve(null)
        }
      }
      img.onerror = () => resolve(null)
      img.src = src
    })
    cache.set(src, promise)
  }
  return promise
}

/** Rough lightness check for a manually given CSS color
 *  (#rgb/#rrggbb, rgb()/hsl() strings); unknown formats → false (light). */
export function isDarkColor(css: string): boolean {
  const hex = css.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]
  if (hex) {
    const n =
      hex.length === 3
        ? hex.split('').map((c) => parseInt(c + c, 16))
        : [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
    return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255 < 0.5
  }
  const nums = css.match(/[\d.]+/g)?.map(Number) ?? []
  if (/^hsla?\(/i.test(css) && nums.length >= 3)
    return nums[2] / (nums[2] > 1 ? 100 : 1) < 0.5
  if (/^rgba?\(/i.test(css) && nums.length >= 3)
    return (0.2126 * nums[0] + 0.7152 * nums[1] + 0.0722 * nums[2]) / 255 < 0.5
  return false
}

/** React hook wrapper — returns null while extracting or on failure */
export function useDominantColor(src?: string): DominantTone | null {
  const [color, setColor] = useState<DominantTone | null>(null)
  useEffect(() => {
    let cancelled = false
    setColor(null)
    if (src) {
      dominantColor(src).then((c) => {
        if (!cancelled) setColor(c)
      })
    }
    return () => {
      cancelled = true
    }
  }, [src])
  return color
}
