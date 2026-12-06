import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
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

type Swipe = { x: number; y: number; id: number; moved: boolean }

function Lightbox() {
  const { images, index } = useLightboxState()
  const image = images[index]
  const src = image?.src ?? null
  const caption = image?.caption
  const hasMany = images.length > 1

  const [zoomed, setZoomed] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const swipeRef = useRef<Swipe | null>(null)
  // A swipe also produces a click on release — swallow it so it doesn't
  // toggle zoom or close the overlay right after navigating
  const swallowClick = useRef(false)

  // Reset zoom when another image opens or on navigation
  useEffect(() => setZoomed(false), [src])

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
    if (zoomed || !hasMany) return
    if ((event.target as Element).closest('button')) return
    swipeRef.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      moved: false,
    }
  }

  const onPointerMove = (event: PointerEvent) => {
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
            className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-colors hover:bg-black/50"
            aria-label="Закрыть"
          >
            <X size={20} className="text-[var(--color-static-white)]" />
          </button>

          <div
            className={cn(
              'absolute inset-0',
              zoomed ? 'overflow-auto' : 'touch-pan-y overflow-hidden',
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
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
