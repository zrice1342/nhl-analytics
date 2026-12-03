import { BOARDS } from '../rink'

export default function Rink() {
  return (
    <g fill="none" stroke="#9ca3af" strokeWidth={0.4}>
      <path d={BOARDS} stroke="#6b7280" strokeWidth={0.6} />
      <line x1={-36.75} y1={11} x2={36.75} y2={11} stroke="#f87171" />                    {/* goal line */}
      <line x1={-42.5} y1={74.5} x2={42.5} y2={74.5} stroke="#60a5fa" strokeWidth={1} /> {/* blue line */}
      <circle cx={-22} cy={31} r={15} stroke="#f87171" />                                {/* faceoff circles */}
      <circle cx={22} cy={31} r={15} stroke="#f87171" />
      <circle cx={-22} cy={31} r={0.8} fill="#f87171" stroke="none" />                   {/* dots */}
      <circle cx={22} cy={31} r={0.8} fill="#f87171" stroke="none" />
      <path d="M -6 11 A 6 6 0 0 0 6 11" fill="#dbeafe" stroke="#f87171" />              {/* crease */}
      <rect x={-3} y={7.67} width={6} height={3.33} stroke="#6b7280" />                  {/* net */}
    </g>
  )
}
