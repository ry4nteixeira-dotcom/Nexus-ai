/** O caminho de uma pergunta em três passos; só o último é o foco. */
const STEPS = ["Seu PDF", "Trecho conferido", "Resposta com página"];
const WIDTH = 168;
const GAP = 28;

export function FlowDiagram() {
  return (
    <svg
      viewBox={`0 0 ${STEPS.length * WIDTH + (STEPS.length - 1) * GAP} 48`}
      role="img"
      aria-label="Do seu PDF sai um trecho conferido, e dele a resposta com a página."
      className="w-full max-w-xl"
    >
      {STEPS.map((step, i) => {
        const x = i * (WIDTH + GAP);
        const focal = i === STEPS.length - 1;
        return (
          <g key={step}>
            {i > 0 && (
              <path
                d={`M${x - GAP + 2} 24h${GAP - 8}m-5-4 5 4-5 4`}
                fill="none"
                stroke="var(--muted)"
                strokeWidth="1.5"
              />
            )}
            <rect
              x={x + 1}
              y="4"
              width={WIDTH - 2}
              height="40"
              rx="4"
              fill={focal ? "var(--action)" : "none"}
              stroke={focal ? "var(--action)" : "var(--field)"}
            />
            <text
              x={x + WIDTH / 2}
              y="29"
              textAnchor="middle"
              fontSize="14"
              fill={focal ? "var(--action-ink)" : "var(--ink)"}
            >
              {step}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
