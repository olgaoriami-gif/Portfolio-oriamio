import orderEntries from 'virtual:portfolio-order'
import { normalizeSize } from '@/lib/projectContent'

/**
 * Display order, card sizes and stack accent colors on the homepage, read
 * from `public/projects.order` — "<id> [span] [accent]" per line,
 * `#` comments. A "[category]" line starts a section whose lines apply only
 * to that filter ('all' before the first header). Line order = card order;
 * span/accent in a section override the 'all' section values for that filter.
 * A missing span falls back to the 'all' section, then frontmatter `size:`;
 * a missing accent falls back to 'all', then the extracted cover color.
 * Projects not listed in the active section go to the end in global order.
 */
const rank = new Map(
  orderEntries
    .filter((entry) => entry.section === 'all')
    .map((entry, index) => [entry.id, index]),
)
const spans = new Map(
  orderEntries
    .filter((entry) => entry.section === 'all' && entry.size)
    .map((entry) => [entry.id, normalizeSize(entry.size!)] as const)
    .filter((pair): pair is readonly [string, number] => pair[1] !== undefined),
)
const accents = new Map(
  orderEntries
    .filter((entry) => entry.section === 'all' && entry.color)
    .map((entry) => [entry.id, entry.color!] as const),
)

const sectionRanks = new Map<string, Map<string, number>>()
const sectionSpans = new Map<string, Map<string, number>>()
const sectionAccents = new Map<string, Map<string, string>>()
for (const entry of orderEntries) {
  if (entry.section === 'all') continue
  let section = sectionRanks.get(entry.section)
  if (!section) sectionRanks.set(entry.section, (section = new Map()))
  if (!section.has(entry.id)) section.set(entry.id, section.size)
  const span = entry.size ? normalizeSize(entry.size) : undefined
  if (span !== undefined) {
    let map = sectionSpans.get(entry.section)
    if (!map) sectionSpans.set(entry.section, (map = new Map()))
    map.set(entry.id, span)
  }
  if (entry.color) {
    let map = sectionAccents.get(entry.section)
    if (!map) sectionAccents.set(entry.section, (map = new Map()))
    map.set(entry.id, entry.color)
  }
}

/** Position in projects.order. Under a filter the [category] section wins;
 *  ids unlisted there follow in global order; unlisted ids sort last. */
export function projectRank(id: string, category?: string): number {
  const global = rank.get(id) ?? Number.MAX_SAFE_INTEGER
  if (!category || category === 'all') return global
  const section = sectionRanks.get(category)
  if (!section) return global
  return section.get(id) ?? section.size + Math.min(global, rank.size)
}

/** Card span (1–12): the [category] section wins under a filter, then the
 *  'all' section; undefined falls back to frontmatter */
export function projectSpan(id: string, category?: string): number | undefined {
  if (category && category !== 'all') {
    const span = sectionSpans.get(category)?.get(id)
    if (span !== undefined) return span
  }
  return spans.get(id)
}

/** Stack accent color: the [category] section wins under a filter, then the
 *  'all' section; undefined falls back to the cover color */
export function projectAccent(
  id: string,
  category?: string,
): string | undefined {
  if (category && category !== 'all') {
    const accent = sectionAccents.get(category)?.get(id)
    if (accent !== undefined) return accent
  }
  return accents.get(id)
}
