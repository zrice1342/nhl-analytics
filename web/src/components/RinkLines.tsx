/**
 * A full rink seen from above (200 x 85 ft), drawn as faint lines for the page headers:
 * boards, goal lines, blue lines, red line, centre circle and the four end-zone faceoff
 * circles. Purely decorative.
 */
export default function RinkLines({ className = '' }: { className?: string }) {
  const endCircles = [
    [31, 20.5],
    [31, 64.5],
    [169, 20.5],
    [169, 64.5],
  ]
  return (
    <svg viewBox="-2 -2 204 89" className={className} aria-hidden fill="none" preserveAspectRatio="xMidYMid slice">
      <rect x="0" y="0" width="200" height="85" rx="28" stroke="currentColor" strokeWidth="0.6" />
      <line x1="11" y1="2" x2="11" y2="83" stroke="currentColor" strokeWidth="0.4" />
      <line x1="189" y1="2" x2="189" y2="83" stroke="currentColor" strokeWidth="0.4" />
      <line x1="75" y1="0" x2="75" y2="85" stroke="#60a5fa" strokeWidth="1.2" />
      <line x1="125" y1="0" x2="125" y2="85" stroke="#60a5fa" strokeWidth="1.2" />
      <line x1="100" y1="0" x2="100" y2="85" stroke="#f87171" strokeWidth="1.2" />
      <circle cx="100" cy="42.5" r="15" stroke="currentColor" strokeWidth="0.5" />
      <circle cx="100" cy="42.5" r="0.8" fill="currentColor" />
      {endCircles.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="15" stroke="#f87171" strokeWidth="0.5" />
          <circle cx={x} cy={y} r="1" fill="#f87171" />
        </g>
      ))}
      {/* goal creases */}
      <path d="M 11 38.5 A 6 6 0 0 1 11 46.5" stroke="#60a5fa" strokeWidth="0.5" transform="translate(0 0)" />
      <path d="M 189 38.5 A 6 6 0 0 0 189 46.5" stroke="#60a5fa" strokeWidth="0.5" />
    </svg>
  )
}
