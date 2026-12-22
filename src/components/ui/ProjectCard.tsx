import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isDarkColor, useDominantColor } from '@/lib/dominantColor'
import { typograph } from '@/lib/typograph'

export type ProjectCardProps = {
  title: string
  image: string
  /** Project year — rendered as a badge in the top-right corner */
  year?: string
  /** Card width in grid columns (1–12) — also sets its minimum height */
  span?: number
  /** Custom border color, e.g. 'border-red-500' or any CSS color via style */
  borderColor?: string
  /** Custom background color */
  bgColor?: string
  /** Stack-layer tint — falls back to the cover's extracted color */
  accentColor?: string
  /** Whether the card opens project content */
  interactive?: boolean
  /** Whether the card has a content page and gets the stack hover effect */
  hasContent?: boolean
  /** Additional className */
  className?: string
}

/**
 * Minimum height per column span (wider card → taller floor).
 * Within a grid row all cards stretch to the tallest one.
 */
const spanMinHeights: Record<number, string> = {
  1: 'min-h-[20vh] md:min-h-[24vh]',
  2: 'min-h-[24vh] md:min-h-[28vh]',
  3: 'min-h-[30vh] md:min-h-[36vh]',
  4: 'min-h-[35vh] md:min-h-[40vh]',
  5: 'min-h-[40vh] md:min-h-[48vh]',
  6: 'min-h-[45vh] md:min-h-[55vh]',
  7: 'min-h-[48vh] md:min-h-[58vh]',
  8: 'min-h-[50vh] md:min-h-[60vh]',
  9: 'min-h-[53vh] md:min-h-[63vh]',
  10: 'min-h-[55vh] md:min-h-[65vh]',
  11: 'min-h-[58vh] md:min-h-[68vh]',
  12: 'min-h-[60vh] md:min-h-[70vh] min-[1921px]:min-h-[60vh]',
}

/** Peak tilt angle in degrees at the card edge (pointer-follow effect) */
const MAX_TILT = 3
/** Span at which the tilt keeps full strength — wider cards tilt less
    so the edge displacement stays visually uniform across sizes */
const TILT_REFERENCE_SPAN = 4

function ProjectCard({
  title,
  image,
  year,
  span = 6,
  borderColor,
  bgColor,
  accentColor,
  interactive = false,
  hasContent = false,
  className,
}: ProjectCardProps) {
  const coverColor = useDominantColor(image)
  // Manual accent: "#hex" or "#hex2,#hex3" — exact colors for stack
  // layers 2 and 3 behind the cover (layer 1), no shifting.
  const manual = accentColor
    ?.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const accent = manual?.[0] ?? coverColor?.color ?? null
  // Auto mode shifts light tones toward black, dark tones toward white —
  // same hue, subtle contrast step per layer
  const dark = manual?.[0]
    ? isDarkColor(manual[0])
    : (coverColor?.dark ?? false)
  const pole = dark ? '#ffffff' : '#000000'
  // Stack index 1 is painted on top of index 0, so index 1 sits right
  // behind the cover (layer 2) and index 0 is the deepest (layer 3) —
  // manual shades count from the cover outwards
  const layerBackground = (index: number): string | undefined => {
    if (manual?.[1 - index]) return manual[1 - index]
    if (!accent) return undefined
    return `color-mix(in srgb, ${accent} ${93 - index * 7}%, ${pole})`
  }

  const reduceMotion = useReducedMotion()
  const tiltX = useMotionValue(0)
  const tiltY = useMotionValue(0)
  const rotateX = useSpring(tiltX, { stiffness: 260, damping: 22, mass: 0.6 })
  const rotateY = useSpring(tiltY, { stiffness: 260, damping: 22, mass: 0.6 })
  // Stack layers chase the same tilt with lazier springs and a bit more
  // amplitude — the stack splays slightly instead of moving rigidly
  const lazyX1 = useSpring(tiltX, { stiffness: 150, damping: 17, mass: 0.9 })
  const lazyY1 = useSpring(tiltY, { stiffness: 150, damping: 17, mass: 0.9 })
  const lazyX2 = useSpring(tiltX, { stiffness: 100, damping: 15, mass: 1.1 })
  const lazyY2 = useSpring(tiltY, { stiffness: 100, damping: 15, mass: 1.1 })
  const layerRotations = [
    { x: useTransform(lazyX1, (v) => v * 1.3), y: useTransform(lazyY1, (v) => v * 1.3) },
    { x: useTransform(lazyX2, (v) => v * 1.6), y: useTransform(lazyY2, (v) => v * 1.6) },
  ]

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || reduceMotion) return
    const rect = event.currentTarget.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width - 0.5
    const py = (event.clientY - rect.top) / rect.height - 0.5
    const maxTilt = MAX_TILT * Math.min(1, TILT_REFERENCE_SPAN / span)
    tiltX.set(-py * maxTilt)
    tiltY.set(px * maxTilt)
  }
  const handlePointerLeave = () => {
    tiltX.set(0)
    tiltY.set(0)
  }

  const seed = [...title].reduce((sum, character) => sum + character.charCodeAt(0), 0)
  const direction = seed % 2 === 0 ? 1 : -1
  const stackLayers = [
    { rotate: direction * (1 + (seed % 15) / 10), x: direction * (8 + (seed % 7)), y: 8 },
    { rotate: direction * -(1 + (seed % 12) / 10), x: direction * -(12 + (seed % 6)), y: 6 },
  ]

  const cardStyle: React.CSSProperties = {
    ...(borderColor ? { borderColor } : {}),
    ...(bgColor ? { backgroundColor: bgColor } : {}),
  }

  return (
    <motion.div
      whileHover={{ y: -6 }}
      transition={{ duration: 0.25 }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      className={cn('group h-full', className)}
    >
      <div className="relative h-full">
        {hasContent &&
          stackLayers.map((layer, index) => (
            <motion.div
              key={index}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[24px] bg-bg-card opacity-0 shadow-none transition-all duration-300 ease-out group-hover:opacity-100"
              style={{
                x: layer.x,
                y: layer.y,
                rotate: layer.rotate,
                rotateX: layerRotations[index].x,
                rotateY: layerRotations[index].y,
                transformPerspective: 900,
                ...(layerBackground(index)
                  ? { backgroundColor: layerBackground(index) }
                  : {}),
              }}
            />
          ))}
        <div
          className={cn(
            'relative h-full overflow-hidden rounded-[24px] bg-bg-card',
            spanMinHeights[Math.min(Math.max(Math.round(span), 1), 12)],
          )}
          style={cardStyle}
        >
          {image ? (
            <img
              src={image}
              alt={title}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
          ) : null}
          {year ? (
            <span className="absolute right-4 top-4 rounded-full border-[2px] border-white/70 bg-bg/50 px-2.5 py-1 text-xs font-medium leading-none text-white [text-shadow:0_0.5px_1px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-300 [@media(hover:hover)]:-translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 md:right-6 md:top-6 md:px-3 md:text-sm lg:right-8 lg:top-8">
              {year}
            </span>
          ) : null}
          <div className="absolute inset-x-0 bottom-0 flex items-end gap-[6px] p-4 md:p-6 lg:p-8">
            <h2 className="max-w-full rounded-full border-[2px] border-white/70 bg-bg/50 px-3 py-1 font-[family-name:var(--font-heading)] text-base font-medium leading-tight text-white [text-shadow:0_0.5px_1px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-300 [@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 md:px-4 md:text-lg">
              {typograph(title)}
            </h2>
            {interactive && (
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 translate-y-2 items-center justify-center rounded-full border-2 border-white/70 bg-bg/50 text-white opacity-0 backdrop-blur-md transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
              >
                <ArrowDown
                  size={18}
                  strokeWidth={2}
                  className="group-hover:animate-bounce"
                />
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export default ProjectCard
