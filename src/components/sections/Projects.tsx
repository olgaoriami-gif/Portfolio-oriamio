import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'

import { type Category } from '@/components/ui/CategorySwitcher'
import ProjectCard from '@/components/ui/ProjectCard'
import ExpandedProject from '@/components/ui/ExpandedProject'
import ShareButton from '@/components/ui/ShareButton'
import {
  itemCategories,
  portfolioItems,
  type PortfolioItem,
} from '@/lib/portfolioData'
import { isDraft } from '@/lib/drafts'
import { isLightboxOpen } from '@/lib/lightboxStore'
import { useAboutState } from '@/lib/aboutStore'
import ContactIcons from '@/components/ui/ContactIcons'
import { projectAccent, projectRank, projectSpan } from '@/lib/projectOrder'
import { trackGoal } from '@/lib/analytics'
import { typograph } from '@/lib/typograph'
import {
  fetchFrontmatter,
  fetchProjectContent,
  projectContentFile,
  type ParsedProject,
} from '@/lib/projectContent'

// Fallback copy — public/hero.md overrides it at runtime.
// "[avatar]" in heading is replaced with the portrait image.
const heroContent = {
  heading: 'Оля [avatar] Баранова',
  description:
    'Графика, 3D и дизайн-системы — от иллюстрации до библиотеки компонентов',
}

const heroAvatar = `${import.meta.env.BASE_URL}about/foto-avatar.webp`

/** Intro card — the first grid cell on "All" only; span/accent come from projects.order */
function HeroCard({ hero }: { hero: typeof heroContent }) {
  const span = projectSpan('hero') ?? 7
  const accent = projectAccent('hero')?.split(',')[0]?.trim()
  return (
    <motion.div
      initial={{ opacity: 0, y: 32 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      className={`relative ${spanClasses[span] ?? 'md:col-span-7'}`}
    >
      <div
        className="flex h-full min-h-[36vh] flex-col justify-end gap-6 rounded-[24px] border-[2px] p-6 md:min-h-[42vh] md:gap-8 md:p-8 lg:p-10"
        style={{ borderColor: accent ?? 'var(--color-border)' }}
      >
        <h1 className="text-pretty font-[family-name:var(--font-heading)] text-2xl font-medium leading-[1.1] tracking-tight text-fg md:text-3xl lg:text-4xl">
          {hero.heading.split('[avatar]').map((part, i) => (
            <Fragment key={i}>
              {i > 0 && (
                <img
                  src={heroAvatar}
                  alt=""
                  className="-my-[0.35em] inline-block h-[1.6em] w-[1.6em] rounded-full object-cover align-[-0.2em]"
                />
              )}
              {typograph(part)}
            </Fragment>
          ))}
        </h1>
        <div className="flex flex-col items-start gap-4">
          <p className="max-w-2xl text-sm leading-relaxed text-fg-secondary md:text-base">
            {typograph(hero.description)}
          </p>
          <ContactIcons placement="hero" />
        </div>
      </div>
    </motion.div>
  )
}

const spanClasses: Record<number, string> = {
  1: 'md:col-span-1',
  2: 'md:col-span-2',
  3: 'md:col-span-3',
  4: 'md:col-span-4',
  5: 'md:col-span-5',
  6: 'md:col-span-6',
  7: 'md:col-span-7',
  8: 'md:col-span-8',
  9: 'md:col-span-9',
  10: 'md:col-span-10',
  11: 'md:col-span-11',
  12: 'md:col-span-12',
}



function Projects() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const raw = searchParams.get('category')
  const active: Category =
    raw === 'all' ||
    raw === '3d' ||
    raw === '2d' ||
    raw === 'type' ||
    raw === 'design-system'
      ? raw
      : 'all'
  const showDrafts = searchParams.has('drafts')
  const expandedId = searchParams.get('project')
  const { open: aboutOpen } = useAboutState()

  // Card clicks push ?project=<id>; prev/next replaces it instead, so flipping
  // through projects doesn't grow the history stack
  const openedFromGrid = useRef(false)

  const [mdContent, setMdContent] = useState<Record<string, ParsedProject>>({})
  const [hero, setHero] = useState(heroContent)

  // public/hero.md frontmatter overrides the fallback copy
  useEffect(() => {
    fetchFrontmatter(`${import.meta.env.BASE_URL}hero.md`).then((attrs) => {
      if (attrs) {
        setHero({
          heading: attrs.heading || heroContent.heading,
          description: attrs.description || heroContent.description,
        })
      }
    })
  }, [])

  useEffect(() => {
    const projects = portfolioItems.filter(
      (item): item is Extract<PortfolioItem, { type: 'project' }> =>
        item.type === 'project',
    )

    projects.forEach((project) => {
      fetchProjectContent(projectContentFile(project)).then((parsed) => {
        if (parsed) {
          setMdContent((previous) =>
            previous[project.id]
              ? previous
              : { ...previous, [project.id]: parsed },
          )
        }
      })
    })
  }, [])

  const openProject = useCallback(
    (id: string, replace = false) => {
      if (!replace) openedFromGrid.current = true
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.set('project', id)
          return next
        },
        { replace },
      )
    },
    [setSearchParams],
  )

  // Card clicks push a history entry — closing them goes back to the grid.
  // A deep link is the session's own entry — closing it just drops the param,
  // otherwise Back would leave the site.
  const closeProject = useCallback(() => {
    if (openedFromGrid.current) {
      openedFromGrid.current = false
      navigate(-1)
    } else {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('project')
          return next
        },
        { replace: true },
      )
    }
  }, [navigate, setSearchParams])

  // Switching the category invalidates an open project
  const prevActive = useRef(active)
  useEffect(() => {
    if (prevActive.current === active) return
    prevActive.current = active
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('project')
        return next
      },
      { replace: true },
    )
  }, [active, setSearchParams])

  const projects = useMemo(
    () =>
      portfolioItems
        .filter(
          (item): item is Extract<PortfolioItem, { type: 'project' }> =>
            item.type === 'project' &&
            (showDrafts || !isDraft(item.id)) &&
            (active === 'all' ||
              itemCategories(item, mdContent[item.id]?.meta.categories).includes(
                active,
              )),
        )
        // projects.order wins — its [category] section under a filter,
        // the global list otherwise; unlisted ids sort last
        .sort((a, b) => projectRank(a.id, active) - projectRank(b.id, active)),
    [active, mdContent, showDrafts],
  )

  const activeProject = useMemo(
    () => projects.find((project) => project.id === expandedId) ?? null,
    [expandedId, projects],
  )

  const expandedIndex = activeProject
    ? projects.findIndex((project) => project.id === activeProject.id)
    : -1
  const prevProject = expandedIndex > 0 ? projects[expandedIndex - 1] : null
  const nextProject =
    expandedIndex >= 0 && expandedIndex < projects.length - 1
      ? projects[expandedIndex + 1]
      : null

  // Locks page scroll; Escape closes, arrows flip to prev/next project
  useEffect(() => {
    if (!expandedId) return
    const prevOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      // Inside the lightbox or about modal keys belong to that top layer
      if (isLightboxOpen() || aboutOpen) return
      if (event.key === 'Escape') closeProject()
      else if (event.key === 'ArrowLeft' && prevProject)
        openProject(prevProject.id, true)
      else if (event.key === 'ArrowRight' && nextProject)
        openProject(nextProject.id, true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.documentElement.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [
    expandedId,
    prevProject,
    nextProject,
    openProject,
    closeProject,
    aboutOpen,
  ])

  useEffect(() => {
    if (activeProject)
      trackGoal('open_project', { project: activeProject.id, via: 'grid' })
  }, [activeProject])


  const expandedMeta = activeProject ? mdContent[activeProject.id]?.meta : undefined
  const siblingTitle = (item: PortfolioItem) =>
    mdContent[item.id]?.meta.title ?? item.title ?? item.id

  return (
    <section id="projects" className="py-8">
      <div className="mx-auto w-full px-6">
        <motion.div
          key={active}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="grid grid-cols-1 gap-6 md:grid-cols-12"
        >
          {active === 'all' && <HeroCard hero={hero} />}
          {projects.map((project, index) => {
            const parsed = mdContent[project.id]
            const meta = parsed?.meta
            const title = meta?.title ?? project.title ?? project.id
            const image = meta?.cover ?? project.image ?? ''
            const year = meta?.year ?? project.year?.toString()
            const span = projectSpan(project.id, active) ?? meta?.span ?? 6
            const isDynamic = Boolean(parsed)

            return (
              <motion.a
                key={project.id}
                id={`card-${project.id}`}
                href={
                  isDynamic
                    ? `${import.meta.env.BASE_URL}projects/${project.id}`
                    : undefined
                }
                initial={{ opacity: 0, y: 32 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                onClick={
                  isDynamic
                    ? (event) => {
                        // Modified clicks open the standalone page in a new tab
                        if (
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return
                        event.preventDefault()
                        openProject(project.id)
                      }
                    : undefined
                }
                onKeyDown={
                  isDynamic
                    ? (event) => {
                        // Enter activates the link natively; Space does not
                        if (event.key === ' ') {
                          event.preventDefault()
                          openProject(project.id)
                        }
                      }
                    : undefined
                }
                className={`${spanClasses[span]} relative block ${
                  isDynamic
                    ? 'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-4 focus-visible:ring-offset-bg'
                    : ''
                }`}
              >
                {showDrafts && isDraft(project.id) && (
                  <span className="absolute left-3 top-3 z-10 rounded-md bg-black/60 px-2 py-1 text-xs font-medium uppercase tracking-wide text-white">
                    draft
                  </span>
                )}
                <ProjectCard
                  title={title}
                  image={image}
                  year={year}
                  span={span}
                  borderColor={project.borderColor}
                  bgColor={project.bgColor}
                  accentColor={
                    projectAccent(project.id, active) ??
                    meta?.accent ??
                    project.accent
                  }
                  interactive={isDynamic}
                  hasContent={isDynamic}
                />
              </motion.a>
            )
          })}
        </motion.div>
      </div>

      {/* Expanded project — full-screen modal; the grid never reflows */}
      <AnimatePresence>
        {activeProject ? (
          <motion.div
            key="project-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-bg"
          >
            {/* Bleeds past the viewport so page content doesn't show
                through floating browser chrome (URL bar, toolbars) */}
            <div
              aria-hidden="true"
              className="fixed -inset-y-[20vh] inset-x-0 -z-10 bg-bg"
            />
            {/* Pinned controls — stay top-right while scrolling */}
            <div
              data-preview-bar
              className="fixed right-4 top-[calc(1rem+env(safe-area-inset-top))] z-10 flex items-center gap-2"
            >
              <a
                href={`${import.meta.env.BASE_URL}projects/${activeProject.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-8 items-center rounded-full bg-black/30 px-2.5 text-xs text-[var(--color-static-white)] backdrop-blur-sm transition-all duration-200 hover:scale-110 hover:bg-black/50 active:scale-95"
              >
                <ExternalLink size={14} />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] group-hover:ml-1.5 group-hover:max-w-40 group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-40 group-focus-visible:opacity-100">
                  Открыть отдельно
                </span>
              </a>
              <ShareButton
                expandOnHover
                url={new URL(
                  `${import.meta.env.BASE_URL}projects/${activeProject.id}`,
                  window.location.origin,
                ).toString()}
                className="group flex h-8 items-center rounded-full bg-black/30 px-2.5 text-xs text-[var(--color-static-white)] backdrop-blur-sm hover:bg-black/50"
              />
              <button
                type="button"
                onClick={closeProject}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-all duration-200 hover:scale-110 hover:bg-black/50 active:scale-95"
                aria-label="Закрыть"
              >
                <X size={18} className="text-[var(--color-static-white)]" />
              </button>
            </div>

            <motion.div
              id={`expanded-${activeProject.id}`}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ duration: 0.35, ease: [0.25, 0.46, 0.45, 0.94] }}
              className="mx-auto w-full px-6 py-8"
            >
              <div className="mb-6 flex items-center justify-between gap-4 text-sm text-fg-muted">
                <button
                  type="button"
                  onClick={closeProject}
                  className="transition-all duration-200 hover:scale-105 hover:text-fg active:scale-95"
                >
                  ← Все проекты
                </button>
                <div className="flex items-center gap-4">
                  {prevProject && (
                    <button
                      type="button"
                      onClick={() => openProject(prevProject.id, true)}
                      className="flex items-center gap-1 transition-all duration-200 hover:scale-105 hover:text-fg active:scale-95"
                      aria-label={`Предыдущий проект: ${siblingTitle(prevProject)}`}
                    >
                      <ChevronLeft size={16} />
                      <span className="hidden max-w-40 truncate sm:inline">
                        {siblingTitle(prevProject)}
                      </span>
                    </button>
                  )}
                  {nextProject && (
                    <button
                      type="button"
                      onClick={() => openProject(nextProject.id, true)}
                      className="flex items-center gap-1 transition-all duration-200 hover:scale-105 hover:text-fg active:scale-95"
                      aria-label={`Следующий проект: ${siblingTitle(nextProject)}`}
                    >
                      <span className="hidden max-w-40 truncate sm:inline">
                        {siblingTitle(nextProject)}
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  )}
                </div>
              </div>
              <ExpandedProject
                title={
                  expandedMeta?.title ?? activeProject.title ?? activeProject.id
                }
                image={expandedMeta?.cover ?? activeProject.image ?? ''}
                contentFile={projectContentFile(activeProject)}
                borderColor={activeProject.borderColor}
                bgColor={activeProject.bgColor}
                onClose={closeProject}
              />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  )
}

export default Projects
