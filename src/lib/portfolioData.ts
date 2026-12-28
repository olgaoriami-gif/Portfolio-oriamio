import type { Category } from '@/components/ui/CategorySwitcher'

export type PortfolioItem = {
  type: 'project'
  id: string
  /** Fallback title — content.md frontmatter/H1 wins when present */
  title?: string
  /** Fallback cover — content.md frontmatter/first image wins when present */
  image?: string
  /** Fallback year — content.md frontmatter wins when present */
  year?: string | number
  /** Fallback filter categories — content.md frontmatter "category:" wins when present */
  category?: Category | Category[]
  borderColor?: string
  bgColor?: string
  /** Stack-layer tint — content.md frontmatter "accent:" wins when present */
  accent?: string
  /** Path to markdown file. Defaults to "/projects/<id>/content.md" */
  contentFile?: string
}

/** Categories a project belongs to: the frontmatter list wins when present,
 *  otherwise the static field above */
export function itemCategories(
  item: PortfolioItem,
  categories?: Category[],
): Category[] {
  if (categories?.length) return categories
  return Array.isArray(item.category)
    ? item.category
    : item.category
      ? [item.category]
      : []
}

export const portfolioItems: PortfolioItem[] = [
  // ── 3D ──────────────────────────────────────────────
  { type: 'project', id: '3d-discount-email', category: '3d' },
  { type: 'project', id: '3d-lk-illustrations', category: '3d' },
  { type: 'project', id: '3d-success', category: '3d' },
  { type: 'project', id: '3d-insurance-covers', category: '3d' },
  { type: 'project', id: '3d-dark-story', category: ['3d', 'type'] },
  { type: 'project', id: '3d-offices-agents', category: '3d' },
  { type: 'project', id: '3d-boon', category: '3d' },
  { type: 'project', id: '3d-double-trouble', category: ['3d', 'type'] },
  { type: 'project', id: '3d-ms-dom', category: '3d' },
  { type: 'project', id: '3d-ms-avto', category: '3d' },
  { type: 'project', id: '3d-ms-med', category: '3d' },
  { type: 'project', id: '3d-okko-party', category: '3d' },
  { type: 'project', id: '3d-plasticity', category: '3d' },
  { type: 'project', id: '3d-rgs-samoosmotr', category: '3d' },

  // ── 2D ──────────────────────────────────────────────
  { type: 'project', id: '2d-podcast', category: '2d' },
  { type: 'project', id: '2d-yandex-taxi', category: '2d' },
  { type: 'project', id: '2d-lamoda-error', category: '2d' },
  { type: 'project', id: '2d-ozon-doubleb', category: '2d' },
  { type: 'project', id: '2d-ozon-black-friday', category: '2d' },
  { type: 'project', id: '2d-cosmo-wow', category: '2d' },
  { type: 'project', id: '2d-yandex-music', category: '2d' },
  { type: 'project', id: '2d-yandex-kids', category: '2d' },

  // ── Design System ───────────────────────────────────
  { type: 'project', id: 'ds-rgs', category: 'design-system' },
  { type: 'project', id: 'ds-rgs-icons', category: 'design-system' },
]
