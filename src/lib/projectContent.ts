import { useEffect, useState } from 'react'
import type { Category } from '@/components/ui/CategorySwitcher'

/**
 * Project metadata parsed from content.md frontmatter.
 *
 * Frontmatter format (top of content.md):
 * ---
 * title: Название проекта   # optional, falls back to first "# " heading
 * year: 2024                # optional, shown as a badge and used for sorting
 * category: 3d              # optional, filter categories: 2d | 3d | type |
 *                           # design-system — comma-separated for several
 *                           # (e.g. "3d, type" shows the card in both filters)
 * cover: img-cover.png      # optional, falls back to first image in the body
 * size: 6                   # optional, card width in grid columns 1–12
 *                           # (words work too: full=12, half=6, third=4, quarter=3)
 * draft: true               # optional, hides the project from the UI and
 *                           # excludes its folder from the build entirely
 * accent: "#7aa5d8"         # optional, tint for the card's stack layers —
 *                           # overrides the color auto-extracted from the cover
 * ---
 */
export type ProjectMeta = {
  title?: string
  year?: string
  categories?: Category[]
  cover?: string
  /** Card width in grid columns, 1–12 */
  span?: number
  /** Tint color for the card's stack layers (CSS color) */
  accent?: string
}

export type ParsedProject = {
  meta: ProjectMeta
  /** Markdown body with the frontmatter block removed */
  body: string
}

type HasContentFile = { id: string; contentFile?: string }

/** Site base path — "/" in dev, "/Portfolio-oriamio/" in the Pages build */
const BASE_URL = import.meta.env.BASE_URL

/** Path to a project's markdown file. Defaults to <base>/projects/<id>/content.md */
export function projectContentFile(item: HasContentFile) {
  return item.contentFile ?? `${BASE_URL}projects/${item.id}/content.md`
}

function parseFrontmatter(raw: string): {
  attrs: Record<string, string>
  body: string
} {
  const match = raw.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/)
  if (!match) return { attrs: {}, body: raw }

  const attrs: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const colon = trimmed.indexOf(':')
    if (colon === -1) continue
    const key = trimmed.slice(0, colon).trim().toLowerCase()
    let value = trimmed.slice(colon + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (key) attrs[key] = value
  }
  return { attrs, body: raw.slice(match[0].length) }
}

function firstImageSrc(body: string): string | undefined {
  const m = body.match(/!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^)\s]+))/)
  return m?.[1] ?? m?.[2]
}

function firstHeading(body: string): string | undefined {
  return body.match(/^#\s+(.+)$/m)?.[1]?.trim()
}

/** Points a local raster image path at its optimized .webp twin
 *  (produced by scripts/optimize-images.mjs). */
function preferWebp(src: string): string {
  return src.replace(/\.(png|jpe?g|gif)$/i, '.webp')
}

/** Resolves an asset path relative to the content.md directory */
function resolveAssetPath(src: string, contentFile: string): string {
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src)) return src
  const resolved = src.startsWith('/')
    ? `${BASE_URL}${src.slice(1)}`
    : `${contentFile.slice(0, contentFile.lastIndexOf('/'))}/${src}`
  return preferWebp(resolved)
}

/**
 * Rewrites image srcs in the body to paths relative to the site root,
 * resolving plain filenames like ![](photo.png) or ![](<my photo.png>)
 * against the content.md directory — any file name works.
 */
function resolveBodyImages(body: string, contentFile: string): string {
  return body.replace(/!\[([^\]]*)\]\(<?([^)>]+?)>?\)/g, (match, alt, dest) => {
    const src = String(dest).trim()
    if (!src || /["']/.test(src)) return match
    const resolved = resolveAssetPath(src, contentFile)
    return `![${alt}](${/\s/.test(resolved) ? `<${resolved}>` : resolved})`
  })
}

/**
 * Rewrites root-absolute src/href in raw HTML (e.g. <source src="/projects/...">)
 * to include the site base path.
 */
function resolveRootAssetUrls(body: string): string {
  if (BASE_URL === '/') return body
  return body.replace(/(src|href)=(["'])\/(?!\/)/g, `$1=$2${BASE_URL}`)
}

/**
 * Resolves a relative font src inside ::font-preview{src="…"} directives and
 * <font-preview src="…"> tags against the content.md directory — same rules
 * as image paths. Absolute /projects/… paths and external URLs are left to
 * resolveRootAssetUrls (which runs first).
 */
function resolveFontPreviewSrcs(body: string, contentFile: string): string {
  return body.replace(
    /((?:<font-preview\b|:{2,3}\s*font-preview\s*\{)[^>}]*?\bsrc=)(["'])([^"']+)\2/g,
    (match, pre, quote, src) =>
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src) || src.startsWith('/')
        ? match
        : `${pre}${quote}${resolveAssetPath(src.trim(), contentFile)}${quote}`,
  )
}

/**
 * Points src/href attributes in raw HTML (e.g. <img src="photo.png">)
 * at their .webp twins. External URLs are left alone.
 */
function preferWebpInHtml(body: string): string {
  return body.replace(
    /(src|href)=(["'])([^"']+\.(?:png|jpe?g|gif))\2/gi,
    (match, attr, quote, url) =>
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)
        ? match
        : `${attr}=${quote}${preferWebp(url)}${quote}`,
  )
}

/** Normalizes a frontmatter category value: "2D", "ds", "font" → '2d' | '3d' | 'type' | 'design-system'.
 *  Accepts a comma-separated list ("3d, type") — the card shows in each filter. */
function normalizeCategories(value: string): Category[] | undefined {
  const out: Category[] = []
  for (const part of value.split(',')) {
    const v = part.trim().toLowerCase().replace(/[\s_]+/g, '-')
    const c: Category | undefined =
      v === '2d' || v === '3d' || v === 'type' || v === 'design-system'
        ? v
        : v === 'ds' || v === 'designsystem'
          ? 'design-system'
          : v === 'font' || v === 'typography'
            ? 'type'
            : undefined
    if (c && !out.includes(c)) out.push(c)
  }
  return out.length ? out : undefined
}

/** Normalizes a frontmatter size value into a 1–12 column span.
 *  Accepts a plain span ("6"), words ("half") or fractions ("1/2", "50%"). */
const sizeWords: Record<string, number> = {
  full: 12, '1/1': 12, '100': 12, '100%': 12,
  half: 6, '1/2': 6, '50': 6, '50%': 6,
  third: 4, '1/3': 4, '33': 4, '33%': 4,
  quarter: 3, '1/4': 3, '25': 3, '25%': 3,
}

export function normalizeSize(value: string): number | undefined {
  const v = value.trim().toLowerCase()
  if (v in sizeWords) return sizeWords[v]
  const n = Number.parseInt(v, 10)
  if (Number.isFinite(n) && n >= 1 && n <= 12) return n
  return undefined
}

/**
 * Fetches a markdown file and returns its raw frontmatter attributes —
 * unlike fetchProjectContent, keeps every key (used by hero.md and other
 * free-form content files). Returns null when the file is missing.
 */
export async function fetchFrontmatter(
  file: string,
): Promise<Record<string, string> | null> {
  try {
    const res = await fetch(file, { cache: 'no-store' })
    const contentType = res.headers.get('content-type') ?? ''
    if (!res.ok || contentType.includes('text/html')) return null
    return parseFrontmatter(await res.text()).attrs
  } catch {
    return null
  }
}

const cache = new Map<string, Promise<ParsedProject | null>>()

/**
 * Fetches and parses a project's content.md. Results are cached in-memory,
 * so card list and expanded/page views share a single request per file.
 * Returns null when the file is missing (e.g. dev-server SPA fallback).
 */
export function fetchProjectContent(
  contentFile: string,
): Promise<ParsedProject | null> {
  // In dev, skip the in-memory cache so content.md edits show on navigation
  const useCache = !import.meta.env.DEV
  let promise = useCache ? cache.get(contentFile) : undefined
  if (!promise) {
    promise = fetch(contentFile, { cache: 'no-store' })
      .then((res) => {
        const contentType = res.headers.get('content-type') ?? ''
        if (!res.ok || contentType.includes('text/html')) return null
        return res.text()
      })
      .then((raw) => {
        if (raw == null) return null
        const { attrs, body: rawBody } = parseFrontmatter(raw)
        const body = preferWebpInHtml(
          resolveFontPreviewSrcs(
            resolveRootAssetUrls(resolveBodyImages(rawBody, contentFile)),
            contentFile,
          ),
        )
        const cover =
          attrs.cover || firstImageSrc(body)
        return {
          meta: {
            title: attrs.title || firstHeading(body),
            year: attrs.year || undefined,
            categories: attrs.category
              ? normalizeCategories(attrs.category)
              : undefined,
            cover: cover ? resolveAssetPath(cover, contentFile) : undefined,
            span: attrs.size ? normalizeSize(attrs.size) : undefined,
            accent: /^[#a-zA-Z][\w\s(),.%#-]*$/.test(attrs.accent ?? '')
              ? attrs.accent
              : undefined,
          },
          body,
        }
      })
      .catch(() => null)
    if (useCache) cache.set(contentFile, promise)
  }
  return promise
}

/**
 * Loads parsed content (meta + body) for a single project file.
 * Returns undefined while loading, null when there is no file.
 */
export function useProjectContent(contentFile?: string) {
  const [parsed, setParsed] = useState<ParsedProject | null | undefined>(
    contentFile ? undefined : null,
  )

  useEffect(() => {
    if (!contentFile) {
      setParsed(null)
      return
    }
    let cancelled = false
    setParsed(undefined)
    fetchProjectContent(contentFile).then((result) => {
      if (!cancelled) setParsed(result)
    })
    return () => {
      cancelled = true
    }
  }, [contentFile])

  return parsed
}
