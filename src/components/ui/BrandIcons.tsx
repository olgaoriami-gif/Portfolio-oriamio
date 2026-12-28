/** Behance glyph — lucide doesn't ship a Behance icon, "Bē" is the brand mark */
export function BehanceIcon({ size = 16 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ fontSize: size }}
      className="font-extrabold leading-none tracking-tight"
    >
      Bē
    </span>
  )
}
