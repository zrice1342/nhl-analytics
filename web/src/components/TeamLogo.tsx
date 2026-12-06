import { useState } from 'react'
import { logoUrl } from '../teams'

/** a team logo from NHL.com; if it fails to load, the abbreviation shows instead */
export default function TeamLogo({
  abbrev,
  dark = false,
  className = 'h-5 w-5',
}: {
  abbrev: string
  dark?: boolean
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  if (failed) return null
  return (
    <img
      src={logoUrl(abbrev, dark)}
      alt=""
      aria-hidden
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 object-contain ${className}`}
    />
  )
}
