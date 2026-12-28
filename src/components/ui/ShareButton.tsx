import { useEffect, useRef, useState } from 'react'
import { Check, Share2 } from 'lucide-react'
import { trackGoal } from '@/lib/analytics'

type ShareButtonProps = {
  url: string
  className?: string
  /** Label is collapsed until hover/focus — don't add `gap-*` to className then. */
  expandOnHover?: boolean
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    return ok
  }
}

function ShareButton({ url, className = '', expandOnHover }: ShareButtonProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const onClick = async () => {
    if (await copyToClipboard(url)) {
      trackGoal('share_click', { url })
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${className} transition-all duration-200 hover:scale-110 active:scale-95`}
      aria-live="polite"
    >
      {copied ? <Check size={14} /> : <Share2 size={14} />}
      <span
        className={
          expandOnHover
            ? 'max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-300 ease-[cubic-bezier(0.25,0.46,0.45,0.94)] group-hover:ml-1.5 group-hover:max-w-40 group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:max-w-40 group-focus-visible:opacity-100'
            : undefined
        }
      >
        {copied ? 'Скопировано' : 'Поделиться'}
      </span>
    </button>
  )
}

export default ShareButton
