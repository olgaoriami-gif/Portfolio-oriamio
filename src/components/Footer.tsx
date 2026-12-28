import ContactIcons from '@/components/ui/ContactIcons'

function Footer() {
  return (
    <footer className="border-t-[length:var(--border-width)] border-[var(--color-border)] py-6 text-sm text-fg-muted">
      <div className="mx-auto flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4">
        <p>© {new Date().getFullYear()} Portfolio. Все права защищены.</p>
        <ContactIcons placement="footer" className="ml-auto" />
      </div>
    </footer>
  )
}

export default Footer
