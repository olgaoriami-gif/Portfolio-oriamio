import { useEffect, useRef, type CSSProperties } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import remarkGfm from 'remark-gfm'
import remarkDirective from 'remark-directive'
import { visit } from 'unist-util-visit'
import type { Node, Parent } from 'unist'
import { cn } from '@/lib/utils'
import { typograph } from '@/lib/typograph'
import { openLightbox } from '@/lib/lightboxStore'
import FontPreview from '@/components/ui/FontPreview'

type ProjectContentProps = {
  markdown: string
}

type DirectiveNode = Parent & {
  type: 'containerDirective' | 'leafDirective'
  name: string
  attributes: Record<string, string>
}

/**
 * Parses the alt text of an image as a grid span spec:
 *   ![6](src)            → span 6 (of 12), no caption
 *   ![6/4](src)          → span 6 desktop, span 4 on mobile
 *   ![6@4](src)          → span 6 starting at column line 4
 *   ![4@center](src)     → span 4 centered in the 12-col grid
 *   ![6|Caption](src)    → span 6 with caption
 *   ![Caption](src)      → default span with caption
 * Only 1–12 counts as a span; anything else is treated as a caption.
 */
function parseImageAlt(alt?: string | null): {
  span?: number
  start?: number
  mobile?: number
  caption?: string
} {
  if (!alt) return {}
  const m = alt.match(
    /^([1-9]|1[0-2])(?:\/([1-9]|1[0-2]))?(?:@([1-9]|1[0-3]|center|c))?\s*(?:\|\s*([\s\S]*))?$/,
  )
  if (!m) return { caption: alt }
  const start =
    m[3] == null
      ? undefined
      : m[3] === 'center' || m[3] === 'c'
        ? Math.floor((12 - Number(m[1])) / 2) + 1
        : Number(m[3])
  return {
    span: Number(m[1]),
    mobile: m[2] ? Number(m[2]) : undefined,
    start,
    caption: m[4]?.trim() || undefined,
  }
}

/** grid-column value for an item: explicit start/span or the container default */
function gridColumnFor(span?: number, start?: number): string {
  if (!span) return 'span var(--g-span, 1)'
  return start ? `${start} / span ${span}` : `span ${span}`
}

/** Parses video data-span: "8", "8@center", "8@c", "8@3" — same @-syntax as image alts */
function parseVideoSpan(value: unknown): { span?: number; start?: number } {
  const m = String(value ?? '').match(/^([1-9]|1[0-2])(?:@(center|c|[1-9]|1[0-3]))?$/)
  if (!m) return {}
  const span = Number(m[1])
  if (!m[2]) return { span }
  return {
    span,
    start: m[2] === 'center' || m[2] === 'c' ? Math.floor((12 - span) / 2) + 1 : Number(m[2]),
  }
}

type MediaCell = { item: HTMLElement; cell: HTMLElement; media: HTMLElement }

/** Finds the media cell inside a grid item (img/video or its [data-media] wrapper) */
function mediaCellOf(item: HTMLElement): MediaCell | null {
  if (item.matches('img,video')) return { item, cell: item, media: item }
  const cell = item.matches('[data-media]')
    ? item
    : item.querySelector<HTMLElement>(':scope > [data-media]')
  if (!cell) return null
  const media = cell.matches('img,video')
    ? cell
    : cell.querySelector<HTMLElement>('img,video')
  return media ? { item, cell, media } : null
}

function naturalHeightAt(media: HTMLElement, width: number): number | undefined {
  if (media instanceof HTMLImageElement && media.naturalWidth) {
    return (width * media.naturalHeight) / media.naturalWidth
  }
  if (media instanceof HTMLVideoElement && media.videoWidth) {
    return (width * media.videoHeight) / media.videoWidth
  }
  return undefined
}

/**
 * Equalizes media item heights inside a 12-col gallery grid, row by row.
 * Row height = rendered height of its widest item (others crop via
 * object-fit). `data-row-h="<cols>"` on the grid sets a fixed row height
 * in column units instead.
 */
function equalizeGrid(grid: HTMLElement) {
  const cells: MediaCell[] = []
  for (const item of Array.from(grid.children) as HTMLElement[]) {
    if (item.classList.contains('gallery-12')) continue // nested row — handled on its own
    const cell = mediaCellOf(item)
    if (cell) cells.push(cell)
  }

  for (const { item, media } of cells) {
    item.style.height = ''
    media.style.height = ''
    media.style.objectFit = ''
    media.style.width = ''
  }

  const rows = new Map<number, MediaCell[]>()
  for (const c of cells) {
    const top = Math.round(c.item.offsetTop)
    const row = rows.get(top) ?? []
    row.push(c)
    rows.set(top, row)
  }

  const gap = parseFloat(getComputedStyle(grid).rowGap) || 0
  const colW = (grid.getBoundingClientRect().width - 11 * gap) / 12
  const fixedH = Number(grid.dataset.rowH || 0) * colW

  for (const [, rowCells] of rows) {
    let target = fixedH
    if (!target) {
      let widestW = -1
      for (const { item, media } of rowCells) {
        const w = item.getBoundingClientRect().width
        if (w <= widestW) continue
        const h = naturalHeightAt(media, w)
        if (h == null) continue
        widestW = w
        target = h
      }
    }
    if (!target) continue
    // Equalize the media itself, not its wrapper — captions below don't
    // eat into the image height and can't throw the row off
    for (const { media } of rowCells) {
      media.style.height = `${target}px`
      media.style.objectFit = 'cover'
      media.style.width = '100%'
    }
  }
}

function remarkTypography() {
  return (tree: Node) => {
    visit(tree, 'text', (node: Node & { value?: string }) => {
      if (typeof node.value === 'string') node.value = typograph(node.value)
    })
  }
}

function remarkDirectiveLayout() {
  const paddingValue = (value?: string) => {
    if (!value) return null
    if (/^\d+$/.test(value)) return `${Number(value) * 0.25}rem`
    return value
  }
  const applyPadding = (attributes: Record<string, string>, style: Record<string, string>) => {
    const px = paddingValue(attributes.padding)
    const pt = paddingValue(attributes.pt)
    const pb = paddingValue(attributes.pb)
    if (px) style['--pp-x'] = px
    if (pt) style['--pp-t'] = pt
    if (pb) style['--pp-b'] = pb
    return Boolean(px || pt || pb)
  }
  return (tree: Node) => {
    const handleDirective = (node: DirectiveNode) => {
      const { name, attributes } = node
      let className = 'my-6'
      const style: Record<string, string> = {}
      let rowH: string | undefined

      if (name === 'wrapper') {
        className = 'project-content-wrapper my-6'
      } else if (name === 'gallery') {
        const cols = Math.min(parseInt(attributes.cols || '2', 10) || 2, 6)
        const hasPad = applyPadding(attributes, style)
        if (attributes.align) style.textAlign = attributes.align
        style['--g-span'] = String(Math.max(1, Math.floor(12 / cols)))
        if (attributes.height) rowH = attributes.height
        className = `gallery-grid gallery-12 my-6 w-full${hasPad ? ' pc-pad' : ''}`
      } else if (name === 'two-columns') {
        if (applyPadding(attributes, style)) className += ' pc-pad'
        if (attributes.align) style.textAlign = attributes.align
        className += ' grid gap-6 md:grid-cols-2'
      } else if (name === 'one-columns') {
        if (applyPadding(attributes, style)) className += ' pc-pad'
        if (attributes.align) style.textAlign = attributes.align
        className += ' one-columns'
      } else if (name === 'aside') {
        const position = attributes.position === 'right' ? 'md:ml-auto' : 'md:mr-auto'
        className += ` max-w-md rounded-xl bg-bg-card p-4 md:rounded-2xl md:p-6 ${position}`
      } else if (name === 'grid') {
        const cols = Math.min(parseInt(attributes.cols || '1', 10) || 1, 6)
        const hasPad = applyPadding(attributes, style)
        if (attributes.align) style.textAlign = attributes.align
        style['--g-span'] = String(Math.max(1, Math.floor(12 / cols)))
        className = `gallery-grid gallery-12 my-6 w-full${hasPad ? ' pc-pad' : ''}`
      }

      // {span="N/M@center"} — width the block takes on the parent 12-col grid
      // (same spec as image alts); M is the mobile span via --gc-m
      const outer = parseImageAlt(attributes.span)
      if (outer.span) {
        style['grid-column'] = gridColumnFor(outer.span, outer.start)
        if (outer.mobile) style['--gc-m'] = `span ${outer.mobile}`
      }

      const data = ((node as unknown as { data?: Record<string, unknown> }).data ??= {})
      // ::font-preview renders as a <font-preview> element — the components
      // map below swaps it for the FontPreview component
      const isFontPreview = name === 'font-preview'
      data.hName = isFontPreview ? 'font-preview' : 'div'
      data.hProperties = {
        className,
        ...(isFontPreview ? { src: attributes.src, name: attributes.name } : {}),
        ...(rowH ? { 'data-row-h': rowH } : {}),
        style: Object.entries(style)
          .map(([property, value]) => `${property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}: ${value}`)
          .join('; '),
      }
    }
    visit(tree, 'containerDirective', handleDirective)
    visit(tree, 'leafDirective', handleDirective)
  }
}

/**
 * Renders markdown content with styled components.
 *
 * Supported markdown:
 * - # Heading 1, ## Heading 2, ### Heading 3
 * - Regular paragraphs — text blocks sit on the 12-col grid, centered 8-span by default (md+)
 * - **bold**, *italic*
 * - ![alt](image-url) — renders as full-width image
 * - ![N](url) / ![N@start](url) / ![N|caption](url) — image taking N of 12 grid columns, optionally starting at column line N (inside galleries); ![N@center] centers it; ![N/M] uses span M on mobile (default: full width)
 * - Multiple images in a row — auto gallery grid (12-col, equal spans by default)
 * - - bullet lists
 * - > blockquotes
 * - `inline code` and code blocks
 * - --- invisible spacer (15 spacing units = 60px, halves on mobile); --- (N) on its own line — custom size in spacing units; --- (N/M) sets the mobile size; --- (Npx) literal value, no scaling
 * - :::gallery{cols=3 height=4 padding=4 pt=4 pb=8 align="center"}...::: — 12-col image grid; cols sets the default span (12/cols), ![N] overrides per image; <video data-span="N" data-span-m="M"> overrides per video (@center/@c/@N start-line suffixes work like on images); height sets fixed row height in column units (default: height of the widest item per row); optional padding/alignment
 * - :::two-columns{padding=4 pt=4 pb=8 align="justify"}...::: — two-column layout with optional side/top/bottom padding and text alignment
 * - :::one-columns{padding=4 pt=4 pb=8 align="center"}...::: — single text column with optional side/top/bottom padding and alignment
 * - :::aside{position="right"}...::: — highlighted aside block
 * - :::grid{cols=2}...::: — transparent 12-col container (grid-in-grid): children place via ![N]/data-span/--g-span like in a gallery, no card styling
 * - Any container directive takes {span="N/M@center"} — the width it occupies on the parent grid (desktop N, mobile M, @center/@c/@line placement); e.g. :::gallery{span="8/12@center"} narrows a gallery to 8 centered columns on desktop
 * - ::font-preview{src="font.ttf" name="Name"} — live font tester: Cyrillic/Latin/symbol tabs (only glyphs the font actually contains), a custom-text field and a size slider. Also works as raw <font-preview src="…"> HTML
 */
function ProjectContent({ markdown }: ProjectContentProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  // Equalize media heights inside gallery grids: run once rendered, again
  // when media finishes loading, and on container resize.
  useEffect(() => {
    const root = containerRef.current
    if (!root) return
    const grids = Array.from(root.querySelectorAll<HTMLElement>('.gallery-12'))
    if (!grids.length) return
    const run = () => grids.forEach(equalizeGrid)
    run()
    const observer = new ResizeObserver(run)
    grids.forEach((grid) => observer.observe(grid))
    root
      .querySelectorAll<HTMLImageElement>('.gallery-12 img')
      .forEach((img) => {
        if (!img.complete) img.addEventListener('load', run, { once: true })
      })
    root
      .querySelectorAll<HTMLVideoElement>('.gallery-12 video')
      .forEach((video) => {
        if (video.readyState < 1) {
          video.addEventListener('loadedmetadata', run, { once: true })
        }
      })
    return () => observer.disconnect()
  }, [markdown])

  return (
    <div
      ref={containerRef}
      className="project-content gallery-12 grid"
      style={{ '--g-span': '12' } as CSSProperties}
    >
      <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkDirective, remarkTypography, remarkDirectiveLayout]}
      rehypePlugins={[rehypeRaw]}
      components={{
        h1: ({ children }) => (
          <h1 className="mb-4 mt-8 text-2xl font-normal text-fg first:mt-0 md:text-3xl">
            {children}
          </h1>
        ),
        h2: ({ children }) => (
          <h2 className="mb-3 mt-6 text-lg font-normal text-fg first:mt-0 md:text-2xl">
            {children}
          </h2>
        ),
        h3: ({ children }) => (
          <h3 className="mb-2 mt-4 text-base font-normal text-fg first:mt-0 md:text-lg">
            {children}
          </h3>
        ),
        p: ({ children, node }) => {
          // `--- (N)` / `--- N` / `--- Npx` on its own line parses as a plain
          // paragraph — render it as a custom-height spacer (same <hr> semantics
          // as `---`, so the margin-folding CSS applies). N defaults to px.
          const parts = node?.children ?? []
          const rawText = parts
            .map((c) => (c.type === 'text' ? c.value : ''))
            .join('')
          const spacer =
            !parts.some((c) => c.type === 'element') &&
            rawText.match(
              /^\s*-{3,}\s*(?:\(?\s*(\d+(?:\.\d+)?)\s*([a-z%]*)\s*(?:\/\s*(\d+(?:\.\d+)?)\s*)?\)?\s*)?$/,
            )
          if (spacer) {
            const [, size, unit, mobile] = spacer
            // Unitless N counts spacing-scale units (×0.25rem, halves on
            // mobile; N/M sets mobile explicitly). With a unit → literal.
            const style: CSSProperties = unit
              ? { height: `${size}${unit}` }
              : ({
                  '--sp': size ?? '15',
                  ...(mobile ? { '--sp-m': mobile } : {}),
                } as CSSProperties)
            return <hr className="border-0" style={style} />
          }
          // Check if paragraph contains only images — render as gallery
          const images = node?.children?.filter(
            (child) => child.type === 'element' && child.tagName === 'img',
          )
          if (images && images.length > 1) {
            const span = Math.max(1, Math.floor(12 / images.length))
            return (
              <div
                className="gallery-grid gallery-12 my-6 w-full"
                style={{ '--g-span': span } as CSSProperties}
              >
                {children}
              </div>
            )
          }
          // Single image in paragraph — wrap with spacing; inside a grid it
          // takes its own column span (from ![N] or --g-span)
          if (images && images.length === 1) {
            const alt = (images[0] as { properties?: { alt?: string } })
              .properties?.alt
            const { span, start, mobile } = parseImageAlt(alt)
            return (
              <div
                className="my-6 overflow-hidden rounded-xl md:rounded-2xl"
                style={{
                  gridColumn: gridColumnFor(span, start),
                  ...(mobile ? { '--gc-m': `span ${mobile}` } : {}),
                } as CSSProperties}
              >
                {children}
              </div>
            )
          }
          return (
            <p className="my-3 text-sm leading-relaxed text-fg-secondary md:text-base">
              {children}
            </p>
          )
        },
        img: ({ src, alt }) => {
          const { span, start, mobile, caption } = parseImageAlt(alt)
          return (
            <div
              className="m-0"
              data-media
              style={{
                gridColumn: gridColumnFor(span, start),
                ...(mobile ? { '--gc-m': `span ${mobile}` } : {}),
              } as CSSProperties}
            >
              <img
                src={src}
                alt={caption || ''}
                loading="lazy"
                decoding="async"
                onClick={(event) => {
                  const target = event.currentTarget
                  if (target.closest('a')) return
                  if (typeof src !== 'string') return
                  const root = containerRef.current
                  const imgs = root
                    ? Array.from(root.querySelectorAll('img'))
                    : [target]
                  const index = Math.max(0, imgs.indexOf(target))
                  openLightbox(
                    imgs
                      .map((el) => ({
                        src: el.getAttribute('src') || '',
                        caption: el.getAttribute('alt') || undefined,
                      }))
                      .filter((i) => i.src),
                    index,
                  )
                }}
                className="h-auto w-full cursor-zoom-in rounded-xl md:rounded-2xl"
              />
              {caption ? (
                <span className="mt-2 block text-center text-xs text-fg-muted md:text-sm">
                  {caption}
                </span>
              ) : null}
            </div>
          )
        },
        video: ({ children, className, controls, style, ...rest }) => {
          const rec = rest as Record<string, unknown>
          const dataSpan = parseVideoSpan(rec.dataSpan ?? rec['data-span'])
          const dataSpanM = parseVideoSpan(rec.dataSpanM ?? rec['data-span-m'])
          const videoProps = { ...rec }
          delete videoProps.dataSpan
          delete videoProps.dataSpanM
          delete videoProps['data-span']
          delete videoProps['data-span-m']
          return (
          <video
            {...videoProps}
            ref={(el) => {
              // React applies `muted` as a property after mount — too late for
              // the autoplay check, so browsers block it. Force it up front
              // and retry once the source is ready (Safari races otherwise).
              if (!el || el.dataset.autoplayBound) return
              el.dataset.autoplayBound = '1'
              el.defaultMuted = true
              el.muted = true
              const tryPlay = () => el.play().catch(() => {})
              tryPlay()
              el.addEventListener('canplay', tryPlay, { once: true })
            }}
            autoPlay
            muted
            loop
            playsInline
            controls={controls ?? false}
            className={cn('my-6 w-full rounded-xl md:rounded-2xl', className)}
            data-media
            style={{
              gridColumn: gridColumnFor(dataSpan.span, dataSpan.start),
              ...(dataSpanM.span
                ? { '--gc-m': gridColumnFor(dataSpanM.span, dataSpanM.start) }
                : {}),
              ...style,
            } as CSSProperties}
          >
            {children}
          </video>
          )
        },
        ul: ({ children }) => (
          <ul className="my-4 list-inside list-disc space-y-1 text-sm text-fg-secondary md:text-base">
            {children}
          </ul>
        ),
        ol: ({ children }) => (
          <ol className="my-4 list-inside list-decimal space-y-1 text-sm text-fg-secondary md:text-base">
            {children}
          </ol>
        ),
        li: ({ children }) => (
          <li>{children}</li>
        ),
        blockquote: ({ children }) => (
          <blockquote className="my-4 border-l-[length:var(--border-width-accent)] border-[var(--color-border)] pl-4 italic text-fg-muted">
            {children}
          </blockquote>
        ),
        code: ({ children, className }) => {
          const isBlock = className?.includes('language-')
          if (isBlock) {
            return (
              <pre className="my-4 overflow-x-auto rounded-lg bg-bg-elevated p-4">
                <code className="text-xs text-fg-secondary md:text-sm">{children}</code>
              </pre>
            )
          }
          return (
            <code className="rounded bg-bg-card px-1.5 py-0.5 text-xs text-fg-secondary md:text-sm">
              {children}
            </code>
          )
        },
        hr: () => (
          <hr className="border-0" style={{ '--sp': 15 } as CSSProperties} />
        ),
        strong: ({ children }) => (
          <strong className="font-semibold text-fg">{children}</strong>
        ),
        'font-preview': ({ src, name, className, style }) => (
          <FontPreview src={src} name={name} className={className} style={style} />
        ),
        a: ({ href, children, ...props }) => {
          const extra = { ...props } as Record<string, unknown>
          delete extra.node // react-markdown's AST ref must not reach the DOM
          // Download links (raw HTML in content.md) keep their own target
          // and styling; plain links stay external wavy-underlined
          const plain = extra.download == null && extra.target == null
          return (
            <a
              href={href}
              {...extra}
              target={plain ? '_blank' : (extra.target as string | undefined)}
              rel={plain ? 'noopener noreferrer' : undefined}
              className={
                (extra.className as string | undefined) ??
                'text-accent underline decoration-wavy hover:text-accent-hover'
              }
            >
              {children}
            </a>
          )
        },
      }}
    >
      {markdown}
    </ReactMarkdown>
    </div>
  )
}

export default ProjectContent
