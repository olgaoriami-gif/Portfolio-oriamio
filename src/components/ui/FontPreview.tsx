import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'

type FontPreviewProps = {
  /** Font file URL — resolved to an absolute path by projectContent */
  src?: string
  /** Display name — falls back to the file name */
  name?: string
  className?: string
  style?: CSSProperties
}

type TabId = 'cyrillic' | 'latin' | 'symbols'

/** Russian alphabet order — Unicode puts Ё/ё (U+0401/0451) before А */
const CYR_ALPHABET = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'

function sortCyrillic(chars: string[]): string[] {
  const key = (ch: string) => {
    const rank = CYR_ALPHABET.indexOf(ch.toLocaleUpperCase('ru'))
    if (rank < 0) return 1000 + (ch.codePointAt(0) ?? 0) // extended → after the alphabet
    return rank + (ch.toLowerCase() === ch ? 100 : 0) // lowercase block after uppercase
  }
  return [...chars].sort((a, b) => key(a) - key(b))
}

const TABS: {
  id: TabId
  label: string
  ranges: [number, number][]
  sort?: (chars: string[]) => string[]
}[] = [
  {
    id: 'cyrillic',
    label: 'Кириллица',
    ranges: [[0x0400, 0x052f]],
    sort: sortCyrillic,
  },
  {
    id: 'latin',
    label: 'Латиница',
    ranges: [
      [0x0041, 0x005a],
      [0x0061, 0x007a],
      // Latin-1 letters, skipping × (00D7) and ÷ (00F7) — they're math signs
      [0x00c0, 0x00d6],
      [0x00d8, 0x00f6],
      [0x00f8, 0x00ff],
      [0x0100, 0x024f],
      [0x1e00, 0x1eff],
    ],
  },
  {
    id: 'symbols',
    label: 'Цифры и знаки',
    ranges: [
      [0x0030, 0x0039],
      [0x0021, 0x002f],
      [0x003a, 0x0040],
      [0x005b, 0x0060],
      [0x007b, 0x007e],
      [0x00a1, 0x00bf],
      [0x00d7, 0x00d7],
      [0x00f7, 0x00f7],
      [0x2010, 0x205e],
      [0x20a0, 0x20cf],
      [0x2100, 0x218f],
      [0x2190, 0x21ff],
      [0x2200, 0x22ff],
      [0x2300, 0x23ff],
      [0x25a0, 0x25ff],
      [0x2600, 0x26ff],
      [0xfb00, 0xfb06],
    ],
  },
]

/** Multi-paragraph sample texts — chips under the tester */
const SAMPLES: { label: string; text: string }[] = [
  {
    label: 'Абзацы · RU',
    text: 'Далеко-далеко за словесными горами в стране гласных и согласных живут рыбные тексты. Вдали от всех живут они в буквенных домах на берегу Семантика большого языкового океана. Маленький ручеёк Даль журчит по всей стране и обеспечивает её всеми необходимыми правилами.\n\nОднажды одна маленькая строчка рыбного текста по имени Lorem решила выйти в большой мир грамматики. Великий Оксмокс предупреждал её о злых запятых, диких знаках вопроса и коварных точках с запятой, но текст не дал себя запутать.',
  },
  {
    label: 'Paragraphs · EN',
    text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.\n\nDuis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  },
]

/** Reading size for paragraph samples — the default 64px is for short text */
const SAMPLE_SIZE = 32

/** Shown when the font's cmap table can't be read */
const FALLBACK: Record<TabId, string> = {
  cyrillic:
    'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдеёжзийклмнопрстуфхцчшщъыьэюя',
  latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  symbols: '0123456789.,;:!?…—–-«»""\'()[]{}@#%&*+/=_©®№°',
}

/**
 * Reads the font's cmap table and returns every code point it maps.
 * Handles format 12 (full range) and formats 4/0 (BMP); returns null when
 * the file can't be parsed so the caller falls back to a preset alphabet.
 */
function parseCmap(buf: ArrayBuffer): Set<number> | null {
  try {
    const view = new DataView(buf)
    if (view.byteLength < 12 || view.getUint32(0) === 0x74746366) return null // 'ttcf'
    const numTables = view.getUint16(4)
    let cmapOff = -1
    for (let i = 0; i < numTables; i++) {
      const rec = 12 + i * 16
      if (rec + 16 > view.byteLength) break
      if (view.getUint32(rec) === 0x636d6170) {
        cmapOff = view.getUint32(rec + 8)
        break
      }
    }
    if (cmapOff < 0 || cmapOff + 4 > view.byteLength) return null

    const subtables = view.getUint16(cmapOff + 2)
    let f4 = -1
    let f12 = -1
    for (let i = 0; i < subtables; i++) {
      const rec = cmapOff + 4 + i * 8
      if (rec + 8 > view.byteLength) break
      const sub = cmapOff + view.getUint32(rec + 4)
      if (sub + 2 > view.byteLength) continue
      const fmt = view.getUint16(sub)
      if (fmt === 12 && f12 < 0) f12 = sub
      else if ((fmt === 4 || fmt === 0) && f4 < 0) f4 = sub
    }

    const cps = new Set<number>()
    if (f12 >= 0) {
      const groups = view.getUint32(f12 + 12)
      for (let i = 0; i < groups; i++) {
        const g = f12 + 16 + i * 12
        if (g + 12 > view.byteLength) break
        for (let cp = view.getUint32(g); cp <= view.getUint32(g + 4); cp++) {
          cps.add(cp)
        }
      }
    }
    if (f4 >= 0 && view.getUint16(f4) === 4) {
      const segCount = view.getUint16(f4 + 6) / 2
      const endBase = f4 + 14
      const startBase = endBase + 2 * segCount + 2
      for (let s = 0; s < segCount; s++) {
        const start = view.getUint16(startBase + 2 * s)
        const end = view.getUint16(endBase + 2 * s)
        for (let cp = start; cp <= end && cp !== 0xffff; cp++) cps.add(cp)
      }
    } else if (f4 >= 0) {
      // format 0: 256-entry byte table — a nonzero glyph index means mapped
      for (let cp = 0; cp < 256 && f4 + 7 + cp < view.byteLength; cp++) {
        if (view.getUint8(f4 + 6 + cp)) cps.add(cp)
      }
    }
    return cps.size ? cps : null
  } catch {
    return null
  }
}

const SIZE_MIN = 16
const SIZE_MAX = 200

function familyFor(src: string): string {
  let hash = 0
  for (let i = 0; i < src.length; i++) {
    hash = (hash * 31 + src.charCodeAt(i)) >>> 0
  }
  return `FontPreview-${hash.toString(36)}`
}

function displayName(src?: string, name?: string): string {
  if (name) return name
  const file = src?.split('/').pop() ?? ''
  return file.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ') || 'Шрифт'
}

/**
 * Live font tester for a .ttf/.otf placed next to the project's content.md.
 * Glyph coverage is read straight from the font's cmap table — the tabs
 * show only characters the font actually contains.
 * Clicking a glyph appends it to the text field.
 */
function FontPreview({ src, name, className, style }: FontPreviewProps) {
  const family = useMemo(() => familyFor(src ?? ''), [src])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [cmap, setCmap] = useState<Set<number> | null>(null)
  const [tab, setTab] = useState<TabId>('cyrillic')
  const [text, setText] = useState(() => displayName(src, name))
  const [size, setSize] = useState(64)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!src || typeof FontFace === 'undefined') {
      setStatus(src ? 'error' : 'loading')
      return
    }
    let cancelled = false
    const face = new FontFace(family, `url("${src}")`)
    setStatus('loading')
    face
      .load()
      .then((loaded) => {
        if (cancelled) return
        document.fonts.add(loaded)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
      document.fonts.delete(face)
    }
  }, [src, family])

  useEffect(() => {
    if (!src) return
    let cancelled = false
    fetch(src)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(res.status)))
      .then((buf) => {
        if (!cancelled) setCmap(parseCmap(buf))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [src])

  const glyphs = useMemo(() => {
    const result = {} as Record<TabId, string[]>
    for (const t of TABS) {
      if (!cmap) {
        result[t.id] = [...FALLBACK[t.id]]
        continue
      }
      const chars: string[] = []
      for (const [lo, hi] of t.ranges) {
        for (let cp = lo; cp <= hi; cp++) {
          if (cmap.has(cp)) chars.push(String.fromCodePoint(cp))
        }
      }
      result[t.id] = t.sort ? t.sort(chars) : chars
    }
    return result
  }, [cmap])

  const tabs = TABS.filter((t) => glyphs[t.id].length > 0)
  const activeTab = glyphs[tab]?.length ? tab : (tabs[0]?.id ?? 'cyrillic')
  const chars = glyphs[activeTab] ?? []

  const appendChar = (ch: string) => {
    setText((current) => current + ch)
    const input = inputRef.current
    if (input) {
      input.focus()
      const end = input.value.length + 1
      input.setSelectionRange(end, end)
    }
  }

  return (
    <div
      className={cn(
        'my-6 w-full rounded-xl bg-bg-elevated p-4 md:rounded-2xl md:p-6',
        className,
      )}
      style={style}
    >
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <span
          className="truncate text-sm text-fg-muted"
          style={status === 'ready' ? { fontFamily: family } : undefined}
        >
          {displayName(src, name)}
        </span>
        {status === 'ready' && (
          <span className="shrink-0 text-xs text-fg-muted">
            {cmap ? `${cmap.size} глифов` : `${chars.length} символов`}
          </span>
        )}
      </div>

      {status === 'error' ? (
        <p className="text-sm text-fg-muted">Не удалось загрузить шрифт.</p>
      ) : (
        <>
          <div className="mb-4 flex w-fit max-w-full flex-wrap gap-0 rounded-full border-[length:var(--border-width-none)] border-[var(--color-border)] bg-bg-card p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                  activeTab === t.id
                    ? 'bg-[var(--color-pill)] text-fg'
                    : 'text-fg-muted hover:text-fg-secondary',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {status === 'loading' ? (
            <p className="mb-6 text-sm text-fg-muted">Загрузка шрифта…</p>
          ) : chars.length === 0 ? (
            <p className="mb-6 text-sm text-fg-muted">
              В шрифте нет этих символов.
            </p>
          ) : (
            <div className="mb-6 grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1 md:grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))]">
              {chars.map((ch) => (
                <button
                  key={ch.codePointAt(0)}
                  type="button"
                  onClick={() => appendChar(ch)}
                  title={`U+${ch.codePointAt(0)!.toString(16).toUpperCase()} — добавить в текст`}
                  className="flex aspect-square items-center justify-center rounded-md text-xl text-fg transition-colors hover:bg-bg-card md:text-6xl"
                  style={{ fontFamily: family }}
                >
                  {ch}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 md:flex-row md:items-start">
            <div className="min-w-0 flex-1">
              <textarea
                ref={inputRef}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Введите свой текст"
                rows={2}
                className="w-full resize-none rounded-lg border border-[var(--color-border)] bg-bg-card px-4 py-2.5 text-sm text-fg outline-none transition-colors placeholder:text-fg-muted focus:border-[var(--color-border-hover)]"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setText(sample.text)
                      setSize(SAMPLE_SIZE)
                    }}
                    className="rounded-full border border-[var(--color-border)] bg-bg-card px-3 py-1 text-xs text-fg-muted transition-colors hover:text-fg-secondary"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3 md:pt-2.5">
              <input
                type="range"
                min={SIZE_MIN}
                max={SIZE_MAX}
                value={size}
                onChange={(event) => setSize(Number(event.target.value))}
                aria-label="Размер текста"
                className="w-full accent-accent md:w-40"
              />
              <span className="w-12 shrink-0 text-right text-sm tabular-nums text-fg-muted">
                {size}px
              </span>
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-xl bg-bg-card p-4 md:p-6">
            <div
              className="whitespace-pre-wrap break-words text-fg"
              style={{
                fontFamily: family,
                fontSize: size,
                lineHeight: 1.15,
              }}
            >
              {text || 'Aa Бб'}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export default FontPreview
