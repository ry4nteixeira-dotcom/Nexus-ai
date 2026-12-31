/** Anel de proporção, sempre acompanhado do número e do nome: a cor não informa sozinha. */
export function Ring({ value, total, color }: { value: number; total: number; color: string }) {
  const percent = total ? Math.round((value / total) * 100) : 0;
  return (
    <span className="relative grid size-13 shrink-0 place-items-center">
      <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r="15.5" fill="none" stroke="#e7e5ef" strokeWidth="3.5" />
        {percent > 0 && (
          <circle
            className="draw"
            cx="18"
            cy="18"
            r="15.5"
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${percent} 100`}
          />
        )}
      </svg>
      <span className="text-xs font-semibold">{percent}%</span>
    </span>
  );
}
