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

/** Uma série só: um ponto por dia, com leitura por toque ou teclado. */
export function AreaChart({ days }: Props) {
  const [active, setActive] = useState<number | null>(null);
  const last = days.length - 1;
  const top = Math.max(4, ...days.map((d) => d.questions));
  const slot = W / days.length;
  const x = (i: number) => slot * i + slot / 2;
  const y = (v: number) => H - PAD - (v / top) * (H - 2 * PAD);
  const line = days.map((d, i) => `${x(i)} ${y(d.questions)}`).join("L");
  function point(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.min(last, Math.max(0, Math.floor(ratio * days.length))));
  }

  function key(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setActive((i) => Math.min(last, Math.max(0, (i ?? last) + step)));
  }

  const left = active === null ? 0 : (x(active) / W) * 100;

  return (
    <div className="relative">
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
          className="relative h-44 min-w-0 flex-1 touch-pan-y "
        >
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="draw size-full" aria-hidden>
            {[0, 0.5, 1].map((f) => (
              <line
                key={f}
                x1="0"
                x2={W}
                y1={y(top * f)}
                y2={y(top * f)}
                stroke="var(--line)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <defs>
              <linearGradient id="usage-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--accent)" stopOpacity="0.32" />
                <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`M${x(0)} ${y(0)}L${line}L${x(last)} ${y(0)}Z`} fill="url(#usage-fill)" />
            <path
              d={`M${line}`}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {days.map((d, i) => (
            <span
              key={d.day}
              aria-hidden
              className={`light-up absolute size-2 -translate-1/2 rounded-full border-2 border-surface bg-accent transition-transform duration-150 ${i === active ? "scale-175" : ""}`}
              style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(d.questions) / H) * 100}%`, animationDelay: `${300 + (i / days.length) * 600}ms` }}
            />
          ))}
          <p
            role="status"
            className={`pointer-events-none absolute -top-3 z-10 rounded-md bg-night px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white ${active === null ? "sr-only" : ""}`}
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
      <div className="sr-only">
      <table>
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
    </div>
  );
}
