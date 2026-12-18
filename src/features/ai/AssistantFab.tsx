import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/cn'

interface Props {
  /** Where the assistant lives on phones and tablets (`/trips/:id/ai`). */
  to: string
  /** Desktop: the button opens and closes the docked panel instead of navigating. */
  desktop: boolean
  panelOpen: boolean
  onToggle: () => void
}

const shape = cn(
  'fab-ai group fixed z-30 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-fg shadow-primary',
  'transition-transform duration-fast ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0',
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
)

/**
 * The trip assistant as a floating action button, bottom right on every trip tab (above the phone bottom nav).
 * It draws attention twice when it appears (a soft glow and a sparkle, under five seconds so nothing keeps moving,
 * WCAG 2.2.2) and again while hovered; nothing moves with reduced motion. On desktop it is hidden while the docked
 * panel is open, which has its own close button.
 */
export function AssistantFab({ to, desktop, panelOpen, onToggle }: Props) {
  // When the docked panel closes, focus comes back here (its close button has just disappeared).
  const button = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(panelOpen)
  useEffect(() => {
    if (wasOpen.current && !panelOpen) button.current?.focus()
    wasOpen.current = panelOpen
  }, [panelOpen])
  const icon = <Sparkles aria-hidden className="fab-ai-icon size-6" />
  if (desktop) {
    if (panelOpen) return null
    return (
      <button ref={button} type="button" className={shape} aria-label="Assistant" title="Ask the trip assistant" onClick={onToggle}>
        {icon}
      </button>
    )
  }
  return (
    <Link to={to} className={shape} aria-label="Assistant" title="Ask the trip assistant">
      {icon}
    </Link>
  )
}
