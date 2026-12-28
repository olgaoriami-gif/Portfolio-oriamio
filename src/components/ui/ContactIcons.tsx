import { contacts } from '@/lib/contacts'
import { trackGoal } from '@/lib/analytics'

/** Round icon links for every contact channel; `placement` goes to Metrika goals */
function ContactIcons({
  placement,
  className = '',
}: {
  placement: string
  className?: string
}) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      {contacts.map(({ label, value, href, icon: Icon, external }) => (
        <a
          key={label}
          href={href}
          aria-label={`${label}: ${value}`}
          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          onClick={() =>
            trackGoal('contact_click', {
              target: label.toLowerCase(),
              placement,
            })
          }
          className="flex h-10 w-10 items-center justify-center rounded-full border-[2px] border-[var(--color-border)] font-medium text-fg-secondary transition-all duration-200 hover:scale-110 hover:border-[var(--color-border-hover)] hover:text-fg active:scale-95"
        >
          <Icon size={16} />
        </a>
      ))}
    </div>
  )
}

export default ContactIcons
