import { useEffect, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Menu, X, Sun, Moon } from 'lucide-react'
import { useTheme } from '@/lib/useTheme'
import CategorySwitcher, { type Category } from '@/components/ui/CategorySwitcher'

function Header() {
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const { theme, toggle } = useTheme()
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()

  const raw = searchParams.get('category')
  const active: Category =
    raw === 'all' ||
    raw === '3d' ||
    raw === '2d' ||
    raw === 'type' ||
    raw === 'design-system'
      ? raw
      : 'all'

  const isHome = location.pathname === '/'

  // Hide on scroll down, reveal after a short upward scroll
  useEffect(() => {
    let lastY = window.scrollY
    let upAccum = 0
    const onScroll = () => {
      const y = window.scrollY
      const dy = y - lastY
      lastY = y
      if (dy > 0) {
        upAccum = 0
        if (y > 120) setHidden(true)
      } else if (dy < 0) {
        upAccum += -dy
        if (upAccum > 50 || y <= 120) setHidden(false)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (open) setHidden(false)
  }, [open])

  const handleCategoryChange = (cat: Category) => {
    setSearchParams({ category: cat })
    setOpen(false)
  }

  const pill =
    'flex items-center rounded-full bg-bg/80 backdrop-blur'

  return (
    <header
      className={`sticky top-[env(safe-area-inset-top)] z-50 transition-transform duration-300 ${
        hidden && !open ? '-translate-y-full' : ''
      }`}
    >
      <div className="mx-auto flex h-20 w-full items-center justify-between px-4">
        <div className={`${pill} px-4 py-2`}>
          <Link
            to="/"
            onClick={() => {
              if (isHome) window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="text-lg font-bold tracking-tight text-fg md:text-xl"
          >
            <span>ORIAMIO</span>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          {isHome && (
            <div className="hidden md:flex">
              <CategorySwitcher active={active} onChange={handleCategoryChange} />
            </div>
          )}

          <div className={`${pill} gap-2 p-1.5`}>
            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggle}
              className="flex h-9 w-9 items-center justify-center rounded-full text-fg-secondary transition-all duration-200 hover:scale-110 hover:bg-bg-elevated hover:text-fg active:scale-95"
              aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {/* Mobile menu button */}
            {isHome && (
              <button
                type="button"
                className="flex h-9 w-9 items-center justify-center rounded-full text-fg-secondary transition-all duration-200 hover:scale-110 hover:bg-bg-elevated hover:text-fg active:scale-95 md:hidden"
                aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
                aria-expanded={open}
                onClick={() => setOpen((s) => !s)}
              >
                {open ? <X size={24} /> : <Menu size={24} />}
              </button>
            )}
          </div>
        </div>
      </div>
      {open && isHome && (
        <div className="mx-4 mb-3 rounded-2xl border-[length:var(--border-width)] border-[var(--color-border)] bg-bg/90 px-4 py-4 backdrop-blur md:hidden">
          <div className="flex justify-center">
            <CategorySwitcher active={active} onChange={handleCategoryChange} />
          </div>
        </div>
      )}
    </header>
  )
}

export default Header
