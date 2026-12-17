import { MessageCircle, Share2 } from 'lucide-react'
import type { Platform } from './platforms'

const svg = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

/** Simple one-colour marks, drawn like the rest of the icon set so the buttons look like one family. */
export function PlatformIcon({ platform, className = 'size-5' }: { platform: Platform; className?: string }) {
  switch (platform) {
    case 'instagram':
      return <svg {...svg} className={className}><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4.5" /><circle cx="17.5" cy="6.5" r="0.75" fill="currentColor" /></svg>
    case 'facebook':
      return <svg {...svg} className={className}><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg>
    case 'x':
      return <svg {...svg} className={className}><path d="M4 4l11.733 16H20L8.267 4z" /><path d="M4 20l6.768-6.768" /><path d="M13.232 10.768L20 4" /></svg>
    case 'whatsapp':
      return <MessageCircle aria-hidden className={className} />
    case 'system':
      return <Share2 aria-hidden className={className} />
  }
}
