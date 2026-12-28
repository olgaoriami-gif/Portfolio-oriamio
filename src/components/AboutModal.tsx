import { useEffect, type MouseEvent } from 'react'
import { AnimatePresence, motion, useMotionValue, useSpring } from 'framer-motion'
import { Instagram, Mail, Send, X } from 'lucide-react'
import { BehanceIcon } from '@/components/ui/BrandIcons'
import { typograph } from '@/lib/typograph'
import { closeAbout, useAboutState } from '@/lib/aboutStore'
import { trackGoal } from '@/lib/analytics'

const aboutContent = {
  heading: 'Оля Баранова',
  description:
    'Я работаю с графикой и дизайн-системами. Любовь к глубине и деталям — именно из этого рождаются мои работы. Для меня важны выразительность, система и баланс между формой и функцией. Могу быть полезна командам для выстраивания и поддержки графических систем, а также для создания уникальных визуальных решений.',
  avatar: `${import.meta.env.BASE_URL}about/foto-avatar.webp`,
}

const contacts = [
  { label: 'Email', value: 'olga.oriami@gmail.com', href: 'mailto:olga.oriami@gmail.com', icon: Mail },
  { label: 'Telegram', value: '@oriamio', href: 'https://t.me/oriamio', icon: Send },
  { label: 'Instagram', value: '@oriamio', href: 'https://instagram.com/oriamio', icon: Instagram },
  { label: 'Behance', value: 'behance.net/oriamio', href: 'https://www.behance.net/oriamio', icon: BehanceIcon },
]

function AboutModal() {
  const { open } = useAboutState()

  const tiltX = useMotionValue(0)
  const tiltY = useMotionValue(0)
  const rotateX = useSpring(tiltX, { stiffness: 180, damping: 20, mass: 0.7 })
  const rotateY = useSpring(tiltY, { stiffness: 180, damping: 20, mass: 0.7 })

  const handleAvatarMove = (event: MouseEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    tiltX.set(y * -16)
    tiltY.set(x * 16)
  }

  const resetAvatarTilt = () => {
    tiltX.set(0)
    tiltY.set(0)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAbout()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          onClick={closeAbout}
        >
          {/* Bleeds past the viewport so page content doesn't show
              through floating browser chrome (URL bar, toolbars) */}
          <div
            aria-hidden="true"
            className="absolute -inset-y-[20vh] inset-x-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Обо мне"
            className="absolute inset-x-4 bottom-4 top-[calc(1rem+env(safe-area-inset-top))] flex flex-col overflow-hidden rounded-[24px] border-[2px] border-[var(--color-border)] bg-bg"
            initial={{ opacity: 0, y: 32, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.98 }}
            transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={closeAbout}
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm transition-all duration-200 hover:scale-110 hover:bg-black/50 active:scale-95"
              aria-label="Закрыть"
            >
              <X size={20} className="text-[var(--color-static-white)]" />
            </button>

            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center gap-8 px-6 py-12 text-center">
                <motion.div
                  initial={{ opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
                  className="w-full max-w-[126px] [perspective:900px] md:max-w-[180px]"
                  onMouseMove={handleAvatarMove}
                  onMouseLeave={resetAvatarTilt}
                >
                  <motion.div
                    style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
                    whileHover={{ scale: 1.04 }}
                    transition={{ duration: 0.25 }}
                  >
                    <img
                      src={aboutContent.avatar}
                      alt="Портрет Оли Барановой"
                      className="w-full object-contain [transform:translateZ(24px)]"
                    />
                  </motion.div>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.15, ease: [0.25, 0.46, 0.45, 0.94] }}
                  className="grid justify-items-center"
                >
                  <h1 className="max-w-2xl text-pretty font-[family-name:var(--font-heading)] text-xl font-medium leading-tight tracking-tight text-fg sm:text-2xl md:text-3xl">
                    {typograph(aboutContent.heading)}
                  </h1>
                  <p className="mt-4 max-w-2xl text-pretty text-sm leading-relaxed text-fg-secondary sm:text-base md:text-lg">
                    {typograph(aboutContent.description)}
                  </p>
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
                  className="flex flex-wrap items-center justify-center gap-3"
                >
                  {contacts.map(({ label, value, href, icon: Icon }) => (
                    <a
                      key={label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${label}: ${value}`}
                      title={value}
                      onClick={() =>
                        trackGoal('contact_click', {
                          target: label.toLowerCase(),
                          placement: 'modal',
                        })
                      }
                      className="flex h-12 w-12 items-center justify-center rounded-full border-[2px] border-[var(--color-border)] font-medium text-fg-secondary transition-all duration-200 hover:scale-110 hover:border-[var(--color-border-hover)] hover:text-fg active:scale-95"
                    >
                      <Icon size={18} />
                    </a>
                  ))}
                </motion.div>

              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default AboutModal
