export function TrophyStarIcon({ className = 'w-9 h-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <polygon
        points="18,2 30,8 34,20 26,32 10,32 2,20 6,8"
        fill="#f7a91c"
        stroke="#102a56"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <polygon
        points="18,6 27,10.5 30,19.5 23.5,28.5 12.5,28.5 6,19.5 9,10.5"
        fill="#ffd93d"
      />
      <path
        d="M12 13h12v4c0 3.5-2.6 6-6 6s-6-2.5-6-6v-4zm3 11h6v2.5h-6V24z"
        fill="#9a5204"
      />
    </svg>
  );
}

export function CrownCoinIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" fill="#f5a214" stroke="#102a56" strokeWidth="2.6" />
      <circle cx="16" cy="16" r="9.8" fill="#ffe24a" />
      <path
        d="M10 20.5L9.2 13l4.2 3.2L16 11.2l2.6 5 4.2-3.2-.8 7.5H10z"
        fill="#b86504"
        stroke="#8d4a02"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StockingIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M10 6h12v10c0 2.5 2 3.6 3.5 5 1.8 1.7 1.4 5.2-1.4 6.6-2.8 1.3-7.6.8-10.6-.4-2.5-1-3.5-3.2-3.5-6.2V6z"
        fill="#e62d3e"
        stroke="#102a56"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect
        x="8.2"
        y="4.5"
        width="15.6"
        height="5.2"
        rx="2.4"
        fill="#f7fbff"
        stroke="#102a56"
        strokeWidth="2.2"
      />
      <circle cx="10.5" cy="10.5" r="2.8" fill="#23b353" stroke="#102a56" strokeWidth="1.5" />
    </svg>
  );
}

export function HoverboardIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <g transform="rotate(-38 18 18)">
        <rect
          x="10.5"
          y="3"
          width="15"
          height="30"
          rx="6.5"
          fill="#ffd23d"
          stroke="#102a56"
          strokeWidth="2.6"
        />
        <rect x="13" y="6" width="10" height="24" rx="4.2" fill="#2c7be5" />
        <path
          d="M14.5 11.5l3.5-3 3.5 3M14.5 17.5l3.5-3 3.5 3M14.5 23.5l3.5-3 3.5 3"
          fill="none"
          stroke="#fff6c7"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function DoubleScoreIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <polygon
        points="16,2 28,9 28,23 16,30 4,23 4,9"
        fill="#2884f0"
        stroke="#102a56"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <text
        x="16"
        y="21"
        textAnchor="middle"
        fill="#ffd93d"
        fontSize="13.5"
        fontWeight="900"
        fontFamily="Fredoka, sans-serif"
      >
        x2
      </text>
    </svg>
  );
}

export function MagnetIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M8 7h5v9a3 3 0 0 0 6 0V7h5v9c0 4.8-3.6 8.5-8 8.5S8 20.8 8 16V7z"
        fill="#ee353b"
        stroke="#102a56"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <rect x="8" y="6.5" width="5" height="4.5" fill="#e6edf5" stroke="#102a56" strokeWidth="1.8" />
      <rect x="19" y="6.5" width="5" height="4.5" fill="#e6edf5" stroke="#102a56" strokeWidth="1.8" />
    </svg>
  );
}

export function SegmentedBar({
  ratio,
  segments = 9,
}: {
  ratio: number;
  segments?: number;
}) {
  const filled = Math.ceil(Math.max(0, Math.min(1, ratio)) * segments);
  return (
    <div className="flex items-center gap-1 rounded-md bg-[#123d7a]/85 px-1.5 py-1 border-2 border-[#4ea4f2]">
      {Array.from({ length: segments }).map((_, i) => (
        <span
          key={i}
          className="h-4 w-2 rounded-xs transition-colors duration-150"
          style={{
            backgroundColor: i < filled ? '#ff8b1f' : 'rgba(13, 38, 76, 0.72)',
            boxShadow: i < filled ? 'inset 0 2px 0 #ffd059' : 'none',
          }}
        />
      ))}
    </div>
  );
}
