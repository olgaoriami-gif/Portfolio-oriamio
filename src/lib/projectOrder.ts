import orderEntries from 'virtual:portfolio-order'
import { normalizeSize } from '@/lib/projectContent'

/**
 * Display order, card sizes and stack accent colors on the homepage, read
 * from `public/projects.order` — "<id> [span] [accent]" per line,
 * `#` comments. Line order = card order; span (1–12) overrides
 * frontmatter `size:`; accent overrides the extracted cover color.
 * Projects not listed go to the end, keeping portfolioData order.
 */
const rank = new Map(orderEntries.map((entry, index) => [entry.id, index]))
const spans = new Map(
  orderEntries
    .filter((entry) => entry.size)
    .map((entry) => [entry.id, normalizeSize(entry.size!)] as const)
    .filter((pair): pair is readonly [string, number] => pair[1] !== undefined),
)
const accents = new Map(
  orderEntries
    .filter((entry) => entry.color)
    .map((entry) => [entry.id, entry.color!] as const),
)

/** Position of a project in projects.order; unlisted ids sort last */
export function projectRank(id: string): number {
  return rank.get(id) ?? Number.MAX_SAFE_INTEGER
}

/** Card span (1–12) from projects.order, or undefined to use frontmatter */
export function projectSpan(id: string): number | undefined {
  return spans.get(id)
}

/** Stack accent color from projects.order, or undefined to extract from the cover */
export function projectAccent(id: string): string | undefined {
  return accents.get(id)
}
