import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import {
  closeLightbox,
  nextLightboxImage,
  prevLightboxImage,
  useLightboxState,
} from '@/lib/lightboxStore'
import { cn } from '@/lib/utils'

const SWIPE_OFFSET = 80
const SWIPE_START = 10
const PINCH_MIN = 1
const PINCH_MAX = 5

type Swipe = { x: number; y: number; id: number; moved: boolean }
type Pt = { x: number; y: number }
type Pinch = { d0: number; mid0: Pt; s0: number; tx0: number; ty0: number }
type Pan = { x0: number; y0: number; tx0: number; ty0: number; moved: boolean }

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function Lightbox() {
  const { images, index } = useLightboxState()
  const image = images[index]
  const src = image?.src ?? null
  const caption = image?.caption
  const hasMany = images.length > 1

  const [zoomed, setZoomed] = useState(false)
  const [gestureZoomed, setGestureZoomed] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<HTMLDivElement>(null)
  const swipeRef = useRef<Swipe | null>(null)
  // Pinch-zoom state: transform applied to zoomRef (scale + pan offsets)
  const zoom = useRef({ s: 1, tx: 0, ty: 0 })
  const pointers = useRef(new Map<number, Pt>())
  const pinchRef = useRef<Pinch | null>(null)
  const panRef = useRef<Pan | null>(null)
  // A swipe also produces a click on release — swallow it so it doesn't
  // toggle zoom or close the overlay right after navigating
  const swallowClick = useRef(false)

  const applyZoom = () => {
    if (zoomRef.current) {
      const z = zoom.current
      zoomRef.current.style.transform =
        z.s === 1 && !z.tx && !z.ty ? '' : `translate(${z.tx}px, ${z.ty}px) scale(${z.s})`
    }
  }

  const clampPan = () => {
    const z = zoom.current
    const box = wrapRef.current?.parentElement
    const img = zoomRef.current?.querySelector('img')
    if (!box || !img) return
    const overX = (img.clientWidth * z.s - box.clientWidth) / 2 + 24
    const overY = (img.clientHeight * z.s - box.clientHeight) / 2 + 24
    z.tx = clamp(z.tx, -Math.max(0, overX), Math.max(0, overX))
    z.ty = clamp(z.ty, -Math.max(0, overY), Math.max(0, overY))
  }

  const resetZoom = useCallback(() => {
    zoom.current = { s: 1, tx: 0, ty: 0 }
    if (zoomRef.current) zoomRef.current.style.transform = ''
    setGestureZoomed(false)
  }, [])

  // Reset zoom when another image opens or on navigation
  useEffect(() => {
    setZoomed(false)
    pointers.current.clear()
    pinchRef.current = null
    panRef.current = null
    resetZoom()
  }, [src, resetZoom])

  useEffect(() => {
    if (!src) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox()
      if (event.key === 'ArrowRight') nextLightboxImage()
      if (event.key === 'ArrowLeft') prevLightboxImage()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [src])

  const onPointerDown = (event: PointerEvent) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if ((event.target as Element).closest('button')) return
    if (zoomed) return // css-zoomed mode pans via native scroll

    if (pointers.current.size === 2) {
      // Second finger down — pinch starts, cancel any swipe/pan
      swipeRef.current = null
      panRef.current = null
      if (wrapRef.current) wrapRef.current.style.transform = ''
      const [a, b] = [...pointers.current.values()]
      const z = zoom.current
      pinchRef.current = { d0: dist(a, b), mid0: mid(a, b), s0: z.s, tx0: z.tx, ty0: z.ty }
      return
    }
    if (pointers.current.size !== 1) return
    if (zoom.current.s > 1) {
      panRef.current = {
        x0: event.clientX,
        y0: event.clientY,
        tx0: zoom.current.tx,
        ty0: zoom.current.ty,
        moved: false,
      }
      return
    }
    if (!hasMany) return
    swipeRef.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      moved: false,
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const pt = pointers.current.get(event.pointerId)
    if (!pt) return
    pt.x = event.clientX
    pt.y = event.clientY

    if (pinchRef.current && pointers.current.size >= 2) {
      const p = pinchRef.current
      const [a, b] = [...pointers.current.values()]
      const z = zoom.current
      z.s = clamp(p.s0 * (dist(a, b) / p.d0), PINCH_MIN, PINCH_MAX)
      z.tx = p.tx0 + (mid(a, b).x - p.mid0.x)
      z.ty = p.ty0 + (mid(a, b).y - p.mid0.y)
      clampPan()
      applyZoom()
      event.preventDefault()
      return
    }

    const pan = panRef.current
    if (pan) {
      pan.moved = true
      const z = zoom.current
      z.tx = pan.tx0 + (event.clientX - pan.x0)
      z.ty = pan.ty0 + (event.clientY - pan.y0)
      clampPan()
      applyZoom()
      event.preventDefault()
      return
    }

    const s = swipeRef.current
    if (!s || event.pointerId !== s.id) return
    const dx = event.clientX - s.x
    const dy = event.clientY - s.y
    if (!s.moved && Math.abs(dx) > SWIPE_START && Math.abs(dx) > Math.abs(dy)) {
      s.moved = true
    }
    if (s.moved) {
      event.preventDefault()
      if (wrapRef.current) {
        wrapRef.current.style.transform = `translateX(${dx}px)`
      }
    }
  }

  const onPointerEnd = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId)

    if (pinchRef.current) {
      if (pointers.current.size < 2) {
        pinchRef.current = null
        swallowClick.current = true
        if (zoom.current.s <= 1.02) {
          resetZoom()
        } else {
          setGestureZoomed(true)
          // Remaining finger keeps panning from its current spot
          const rest = [...pointers.current.values()][0]
          if (rest) {
            const z = zoom.current
            panRef.current = { x0: rest.x, y0: rest.y, tx0: z.tx, ty0: z.ty, moved: true }
          }
        }
      }
      return
    }

    if (panRef.current) {
      if (panRef.current.moved) swallowClick.current = true
      panRef.current = null
      return
    }

    const s = swipeRef.current
    if (!s || event.pointerId !== s.id) return
    const dx = event.clientX - s.x
    swipeRef.current = null
    const w = wrapRef.current
    if (w) {
      w.style.transition = 'transform .25s'
      w.style.transform = ''
      window.setTimeout(() => {
        w.style.transition = ''
      }, 260)
    }
    if (!s.moved) return
    swallowClick.current = true
    if (dx < -SWIPE_OFFSET) nextLightboxImage()
    else if (dx > SWIPE_OFFSET) prevLightboxImage()
  }

  const onOverlayClick = (event: MouseEvent) => {
    event.stopPropagation()
    if (swallowClick.current) {
      swallowClick.current = false
      return
    }
    closeLightbox()
  }

  return (
    <AnimatePresence>
      {src && (
        <motion.div
          key="lightbox"
          className="fixed inset-0 z-[80]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={onOverlayClick}
          role="dialog"
          aria-modal="true"
          aria-label={caption || 'Просмотр изображения'}
        >
          {/* Bleeds past the viewport so page content doesn't show
              through floating browser chrome (URL bar, toolbars) */}
          <div
            aria-hidden="true"
            className="absolute -inset-y-[20vh] inset-x-0 bg-black/80 backdrop-blur-sm"
          />
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              closeLightbox()
            }}
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-all duration-200 hover:scale-110 hover:bg-black/50 active:scale-95"
            aria-label="Закрыть"
          >
            <X size={20} className="text-[var(--color-static-white)]" />
          </button>

          <div
            className={cn(
              'absolute inset-0',
              zoomed ? 'overflow-auto' : 'touch-none overflow-hidden',
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
            onPointerLeave={onPointerEnd}
          >
            <div
              ref={wrapRef}
              className={cn(
                'flex items-center justify-center',
                zoomed
                  ? 'min-h-full w-max min-w-full p-4'
                  : 'h-full w-full p-4 md:p-8',
              )}
            >
              <div
                ref={zoomRef}
                className="flex h-full w-full items-center justify-center"
              >
                <motion.img
                  key={src}
                  src={src}
                  alt={caption || ''}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  onClick={(event) => {
                    event.stopPropagation()
                    if (swallowClick.current) {
                      swallowClick.current = false
                      return
                    }
                    if (gestureZoomed || zoom.current.s > 1) {
                      resetZoom()
                      return
                    }
                    setZoomed((z) => !z)
                  }}
                  className={cn(
                    'block select-none rounded-2xl',
                    zoomed
                      ? 'max-w-none cursor-zoom-out'
                      : 'max-h-full max-w-full cursor-zoom-in object-contain',
                  )}
                  draggable={false}
                />
              </div>
            </div>
          </div>

          {caption || hasMany ? (
            <p className="pointer-events-none absolute inset-x-0 bottom-4 text-center text-xs text-white/70 md:text-sm">
              {caption}
              {caption && hasMany ? ' · ' : ''}
              {hasMany ? `${index + 1} / ${images.length}` : ''}
            </p>
          ) : null}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default Lightbox
