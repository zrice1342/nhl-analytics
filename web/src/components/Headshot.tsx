import { useState } from 'react'

/**
 * A round player photo from NHL.com on a team-coloured disc. Without a photo (or if it
 * fails to load) the disc shows his initials.
 */
export default function Headshot({
  url,
  name,
  color = '#334155',
  className = 'h-12 w-12',
}: {
  url: string | null | undefined
  name: string
  color?: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <span
      className={`relative inline-flex shrink-0 items-end justify-center overflow-hidden rounded-full ring-2 ring-white/20 ${className}`}
      style={{ background: `radial-gradient(circle at 50% 35%, ${color}cc, ${color} 70%)` }}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      ) : (
        <span className="self-center font-display text-lg font-bold text-white/90">{initials}</span>
      )}
    </span>
  )
}
