import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Dashboard } from "../../lib/api/types";
import { plural } from "../../lib/format";

type Props = { days: Dashboard["usage"] };

const W = 600;
const H = 180;
const PAD = 8;

const short = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
const describe = (d: Props["days"][number]) =>
  `${short(d.day)}: ${plural(d.questions, "pergunta", "perguntas")}`;

/** Uma série só: perguntas por dia. Linha de 2px, área suave e leitura por toque ou teclado. */
export function AreaChart({ days }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const last = days.length - 1;
  const top = Math.max(4, ...days.map((d) => d.questions));
  const x = (i: number) => (last ? PAD + (i * (W - 2 * PAD)) / last : W / 2);
  const y = (v: number) => H - PAD - (v / top) * (H - 2 * PAD);
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i)},${y(d.questions)}`).join("");

  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.min(last, Math.max(0, Math.round(ratio * last))));
  }

  function key(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.min(last, Math.max(0, (i ?? last) + step)));
  }

  const left = active === null ? 0 : (x(active) / W) * 100;

  return (
    <div>
      <div className="flex gap-2">
        <div aria-hidden className="flex flex-col justify-between py-px text-xs text-muted">
          <span>{top}</span>
          <span>0</span>
        </div>
        <div
          role="img"
          aria-label="Perguntas por dia. Use as setas para ler cada dia."
          tabIndex={0}
          onFocus={() => setActive(last)}
          onBlur={() => setActive(null)}
          onKeyDown={key}
          onPointerMove={point}
          onPointerLeave={() => setActive(null)}
          className="relative h-44 min-w-0 flex-1 touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-violet"
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full" aria-hidden>
            {[0, 0.5, 1].map((f) => (
              <line
                key={f}
                x1="0"
                x2={W}
                y1={y(top * f)}
                y2={y(top * f)}
                stroke="#e7e5ef"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill="#5b3fd6" fillOpacity=".1" />
            <path
              d={line}
              fill="none"
              stroke="#5b3fd6"
              strokeWidth="2"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {active !== null && (
            <>
              <span
                aria-hidden
                className="absolute inset-y-0 w-px bg-violet/40"
                style={{ left: `${left}%` }}
              />
              <span
                aria-hidden
                className="absolute size-2.5 -translate-1/2 rounded-full bg-violet ring-2 ring-surface"
                style={{ left: `${left}%`, top: `${(y(days[active].questions) / H) * 100}%` }}
              />
            </>
          )}
          <p
            role="status"
            className={`pointer-events-none absolute -top-2 rounded-md bg-navy px-2 py-1 text-xs whitespace-nowrap text-surface ${active === null ? "sr-only" : ""}`}
            style={{ left: `${left}%`, translate: `-${left}% 0` }}
          >
            {active === null ? "" : describe(days[active])}
          </p>
        </div>
      </div>
      <div aria-hidden className="mt-1 flex justify-between pl-5 text-xs text-muted">
        <span>{short(days[0].day)}</span>
        <span>{short(days[Math.floor(last / 2)].day)}</span>
        <span>{short(days[last].day)}</span>
      </div>
      <table className="sr-only">
        <caption>Perguntas por dia</caption>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">Perguntas</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => (
            <tr key={d.day}>
              <th scope="row">{short(d.day)}</th>
              <td>{d.questions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
