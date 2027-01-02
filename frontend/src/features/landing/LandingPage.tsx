import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play } from "lucide-react";
import { Link } from "react-router";
import AgentGate from "../../components/AgentGate";
import { Poster } from "../../components/Poster";
import { buttonClass, PRIVACY_NOTICE, Wordmark } from "../../components/ui";
import { checkHealth } from "../../lib/api/health";
import { TONES } from "../library/cover";
import { Demo } from "./Demo";
import "./landing.css";
import { useParallax } from "./useParallax";

const [COBALT, NAVY, SKY, BLUE, PALE] = TONES;

const STEPS = [
  ["Você envia o PDF", "Contrato, política, manual ou proposta, com texto selecionável."],
  ["O Nexus separa por página", "Cada trecho guarda de qual página saiu."],
  ["A pergunta encontra o trecho", "O texto que responde é marcado na própria página."],
  ["A resposta chega com a prova", "Um clique abre o PDF na página citada."],
];
/** Onde cada passo fica no desenho largo (em % da caixa de 1200 por 1560). */
const STOPS = [
  { node: [36, 16], text: "lg:left-[43%] lg:top-[18.5%]" },
  { node: [27.5, 38.4], text: "lg:left-[37.5%] lg:top-[29.5%]" },
  { node: [62, 62], text: "lg:right-[43%] lg:top-[49.5%] lg:text-right" },
  { node: [50, 87.2], text: "lg:left-[40%] lg:top-[74%]" },
];

const KINDS = [
  { kind: "Contrato", ask: "Quando vence a primeira parcela?", tone: COBALT, sign: "§" },
  { kind: "Política interna", ask: "Quem aprova uma viagem?", tone: SKY, sign: "&" },
  { kind: "Proposta", ask: "O que não está incluído no preço?", tone: BLUE, sign: "%" },
  // a última pergunta é a que a página do fim da cena responde
  { kind: "Manual", ask: "Com que frequência trocar o filtro?", tone: PALE, sign: "¶" },
];

const ARC = [
  { title: "Ata da reunião", tone: SKY, sign: "”" },
  { title: "Contrato de serviços", tone: COBALT, sign: "§" },
  { title: "Política de viagem", tone: PALE, sign: "&" },
  { title: "Manual do equipa\u00admento", tone: NAVY, sign: "¶" },
  { title: "Proposta comercial", tone: BLUE, sign: "%" },
  { title: "Termo de garantia", tone: SKY, sign: "?" },
  { title: "Regras do condo\u00admínio", tone: COBALT, sign: "”" },
  { title: "Edital de licitação", tone: NAVY, sign: "§" },
  { title: "Apólice de seguro", tone: PALE, sign: "%" },
  { title: "Plano de férias", tone: BLUE, sign: "&" },
  { title: "Guia de integração", tone: SKY, sign: "¶" },
  { title: "Contrato de aluguel", tone: COBALT, sign: "?" },
];

const LIMITS = [
  { value: "200", label: "páginas por PDF", tone: COBALT, sign: "¶" },
  { value: "10 MB", label: "por arquivo", tone: NAVY, sign: "%" },
  { value: "1 clique", label: "até a página citada", tone: SKY, sign: "”" },
  { value: "Só você", label: "abre os seus arquivos", tone: BLUE, sign: "&" },
];

/** Linhas de texto desenhadas: a folha sugere conteúdo sem inventar um. */
const Lines = ({ count }: { count: number }) => (
  <div aria-hidden className="space-y-2.5">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="h-1.5 rounded-full bg-line" style={{ width: `${[100, 92, 97, 64][i % 4]}%` }} />
    ))}
  </div>
);

/** Altura de cada faixa da passagem do claro ao escuro, de cima para baixo. */
const STRIPS = [0.5, 0.9, 0.6, 1.3, 0.8, 1.7, 1.2, 2.2, 2.8];

/** Texto apagado no fundo do mergulho: as páginas por onde a busca passa. */
const Depths = ({ className }: { className: string }) => (
  <div data-depths className={`absolute top-0 w-36 space-y-14 md:w-52 ${className}`}>
    {[5, 3, 7, 4, 6, 3, 5, 7].map((count, i) => (
      <div key={i}>
        <div className="mb-4 h-3.5 w-3/5 rounded-full bg-white/10" />
        <div className="opacity-35">
          <Lines count={count} />
        </div>
      </div>
    ))}
  </div>
);

/** Régua de páginas: a rolagem folheia até a página que responde. */
const PAGES = 12;
const Ruler = () => (
  <div className="ruler absolute top-22 right-0 bottom-4 z-10 w-9 rounded-l-xl bg-cobalt py-6 text-white md:top-24 md:w-14">
    <div data-ruler className="relative h-full">
      {Array.from({ length: PAGES }, (_, i) => (
        <span
          key={i}
          style={{ top: `${(i / (PAGES - 1)) * 100}%` }}
          className="absolute right-1.5 -translate-y-1/2 text-xs font-semibold tabular-nums md:right-3"
        >
          {i + 1}
        </span>
      ))}
      <p
        data-page
        className="absolute top-0 right-full -mt-5 flex h-10 items-center gap-1.5 rounded-l-xl bg-white pr-2.5 pl-3.5 font-semibold whitespace-nowrap text-night md:-mt-6 md:h-12 md:pl-4"
      >
        <span className="text-sm max-md:hidden">página</span>
        <span data-page-number className="display min-w-5 text-center text-xl tabular-nums md:min-w-7 md:text-2xl">
          1
        </span>
      </p>
    </div>
  </div>
);

/** A pergunta enfaixada, em 3D. Sem WebGL, o sinal aparece na serifa. */
function Question() {
  const host = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element || !window.matchMedia) return;
    let dispose: (() => void) | undefined;
    let gone = false;
    import("./question")
      .then(({ mountQuestion }) => document.fonts.ready.then(() => mountQuestion))
      .then((mountQuestion) => {
        if (!gone) dispose = mountQuestion(element);
      })
      .catch(() => setFlat(true));
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);
  return (
    <div ref={host} aria-hidden className="pointer-events-none grid size-full place-items-center">
      {flat && <span className="display text-[24rem] leading-none text-cobalt">?</span>}
    </div>
  );
}

const Actions = ({ center = false }: { center?: boolean }) => (
  <div className={`flex flex-wrap gap-2 md:gap-3 ${center ? "justify-center" : ""}`}>
    <Link to="/cadastro" className={`${buttonClass()} min-h-13! px-4.5! text-base! md:px-7!`}>
      Criar conta grátis
    </Link>
    <Link to="/entrar" className={`${buttonClass("quiet")} min-h-13! px-4.5! text-base! md:px-7!`}>
      Já tenho conta
    </Link>
  </div>
);

const MENU = [
  ["#experimente", "Experimentar"],
  ["#como-funciona", "Como funciona"],
  ["#permissao", "Seus dados"],
];

const track = {
  wide: "M1010 -20 C1060 110 900 190 700 215 C560 232 480 240 432 250 C250 290 110 400 150 520 C186 630 330 655 372 560 C406 480 300 440 250 520 C215 590 330 640 560 660 C800 682 960 740 930 850 C905 935 820 945 744 967 C520 1030 330 1090 330 1210 C330 1330 470 1362 600 1360 C820 1356 1010 1300 1240 1230",
  tall: "M60 -10 C60 20 22 40 22 76 C22 150 78 150 78 232 C78 310 22 310 22 388 C22 466 78 466 78 544 C78 600 50 620 50 660",
};

/** O caminho: cinza embaixo, cobalto por cima, desenhado pela rolagem. */
function Track({ d, box, width, className }: { d: string; box: string; width: number; className: string }) {
  return (
    <svg viewBox={box} aria-hidden fill="none" strokeWidth={width} strokeLinecap="round" className={className}>
      <path d={d} stroke="var(--line)" />
      <path d={d} data-track pathLength={1} strokeDasharray="1 1" stroke="var(--cobalt)" />
    </svg>
  );
}

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [gate, setGate] = useState<"allow" | "deny" | null>(null);
  useParallax(root);
  // o servidor gratuito dorme: acorda enquanto a pessoa lê
  useEffect(() => void checkHealth(), []);

  return (
    <div ref={root} className="overflow-x-clip">
      <header className="fixed inset-x-0 top-0 z-30 px-3 pt-3 md:px-6 md:pt-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between rounded-full bg-surface/85 py-1.5 pr-1.5 pl-4 shadow-lift backdrop-blur-xl backdrop-saturate-150 [@media(prefers-reduced-transparency:reduce)]:bg-surface">
          <Wordmark className="text-xl" />
          <nav aria-label="Nesta página" className="hidden md:block">
            <ul className="flex gap-8">
              {MENU.map(([to, label]) => (
                <li key={to}>
                  <a href={to} className="relative inline-flex min-h-11 items-center rounded-md font-medium">
                    {label}
                    <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden className="squiggle absolute inset-x-0 bottom-1 h-1.5 w-full text-accent">
                      <path d="M1 5 C12 1 20 7 32 4 S52 1 64 5 S86 6 99 3" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                    </svg>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <Link to="/entrar" className={buttonClass("quiet")}>
            Entrar
          </Link>
        </div>
      </header>

      <main>
        <div data-hero className="relative isolate overflow-clip lg:h-svh lg:max-h-[1000px] lg:min-h-[680px]">
          <div data-hero-copy className="relative z-20 px-4 pt-28 text-center lg:absolute lg:top-[15%] lg:right-[4%] lg:p-0 lg:text-right">
            <h1 className="display text-[clamp(1.75rem,9.2vw,4.5rem)] lg:text-[clamp(3.5rem,5.5vw,6rem)]">
              Pergunte aos seus PDFs
              <br />
              Confira na página
            </h1>
          </div>
          <div data-hero-foot className="relative z-20 mx-auto mt-5 max-w-sm px-5 md:max-w-lg lg:max-w-sm text-center lg:absolute lg:right-[4%] lg:bottom-[9%] lg:m-0 lg:p-0 lg:text-right">
            <p className="text-lg text-balance text-muted">
              Cada resposta vem com o trecho do documento e a página de onde ele saiu.
            </p>
            <div className="mt-6 lg:[&>div]:justify-end">
              <Actions center />
            </div>
          </div>
          {/* de trás para a frente: o arco de cartazes, a pergunta, o texto */}
          <div className="relative -mt-2 h-[min(56svh,32rem)] min-h-80 md:h-[min(62svh,46rem)] lg:static lg:m-0 lg:h-auto lg:min-h-0">
            <div aria-hidden data-arc data-paused={paused || undefined} className="arc top-[22%] left-1/2 -z-10 lg:top-[43%] lg:left-[62%]">
              {ARC.map(({ title, tone, sign }, i) => (
                <div key={title} style={{ "--i": i } as CSSProperties}>
                  <Poster tone={tone} sign={sign} className="h-full w-full rounded-xl shadow-[0_24px_44px_-18px_rgb(10_18_50/0.5)]">
                    <p className="poster-title">{title}</p>
                  </Poster>
                </div>
              ))}
            </div>
            <div className="absolute inset-0 lg:right-auto lg:w-[52%] lg:pt-16">
              <Question />
            </div>
            <button
              type="button"
              onClick={() => setPaused(!paused)}
              aria-label={paused ? "Retomar o movimento dos cartazes" : "Pausar o movimento dos cartazes"}
              className="absolute right-4 bottom-0 z-20 grid size-11 place-items-center rounded-full bg-surface/85 text-ink shadow-lift motion-reduce:hidden lg:right-auto lg:bottom-6 lg:left-[4%]"
            >
              {paused ? <Play size={17} aria-hidden /> : <Pause size={17} aria-hidden />}
            </button>
          </div>
        </div>

        <div data-scene className="px-4 py-20 md:px-8 lg:py-36">
          <Demo />
        </div>

        <section data-turn aria-labelledby="limits" className="scene-turn relative max-md:px-4">
          <h2 id="limits" className="sr-only">
            O que cabe no Nexus
          </h2>
          <div className="scene-pin">
            <p
              aria-hidden
              data-marquee
              className="marquee display absolute left-0 text-[min(24vw,15svh)] leading-none whitespace-nowrap select-none motion-reduce:hidden lg:text-[min(13vw,15svh)]"
            >
              toda resposta tem uma página • toda resposta tem uma página
            </p>
            <div className="prism-stage motion-reduce:mx-auto motion-reduce:max-w-6xl">
              <ul data-prism className="prism">
                {LIMITS.map(({ value, label, tone, sign }, i) => (
                  <li key={value} style={{ "--i": i } as CSSProperties}>
                    <Poster tone={tone} sign={sign} className="h-full w-full text-center">
                      <p className="pt-[11cqw] text-[6.6cqw] font-semibold">{label}</p>
                      <p className="display mt-1 text-[21cqw] leading-none">{value}</p>
                    </Poster>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section data-flight aria-labelledby="kinds" className="scene-flight night relative bg-canvas">
          <div aria-hidden className="absolute inset-x-0 bottom-full -mb-px flex h-[34svh] flex-col overflow-x-clip motion-reduce:hidden">
            {STRIPS.map((size, i) => (
              <div key={i} data-strip style={{ flexGrow: size }} className={`-mb-px basis-0 bg-canvas ${i % 2 ? "origin-left" : "origin-right"}`} />
            ))}
            <div data-dash className="absolute top-[22%] h-2 w-[26vw] bg-cobalt" />
            <div data-dash className="absolute top-[48%] h-4 w-[34vw] bg-cobalt" />
            <div data-dash className="absolute top-[71%] h-2 w-[18vw] bg-[#c3ceff]" />
          </div>
          <div className="scene-pin px-4 motion-reduce:mx-auto motion-reduce:max-w-5xl motion-reduce:space-y-12 motion-reduce:py-24">
            <div aria-hidden className="motion-reduce:hidden">
              <Depths className="left-[5%]" />
              <Depths className="right-[16%] -mt-40" />
              <Ruler />
            </div>
            <h2
              id="kinds"
              data-flight-title
              className="display mx-auto max-w-4xl text-center text-[min(3rem,12vw)] text-balance motion-safe:absolute motion-safe:left-4 motion-safe:right-12 md:motion-safe:inset-x-16 motion-safe:top-1/2 motion-safe:-translate-y-1/2 md:text-7xl lg:text-8xl"
            >
              Feito para o documento que ninguém quer reler
            </h2>
            <ul className="flight">
              {KINDS.map(({ kind, ask, tone, sign }) => (
                <li key={kind} data-fly>
                  <Poster tone={tone} sign={sign} className="h-full w-full">
                    <p className="px-[9cqw] pt-[9cqw] text-[6.4cqw] font-semibold">{kind}</p>
                    <p className="mt-[2cqw] px-[9cqw] text-[12.5cqw] leading-[1.06] font-extrabold tracking-[-0.035em] text-balance">
                      {ask}
                    </p>
                  </Poster>
                </li>
              ))}
            </ul>
            <div
              data-proof
              className="day motion-safe:absolute motion-safe:top-1/2 motion-safe:left-1/2 motion-safe:-mt-60 motion-safe:-ml-[min(11.5rem,45vw)] md:motion-safe:-ml-42 motion-reduce:mx-auto w-[min(21rem,79vw)]"
            >
              <div className="rounded-xl bg-surface p-7 text-sm leading-relaxed shadow-float md:p-8">
                <p className="display mb-5 text-2xl">Troca do filtro</p>
                <Lines count={4} />
                <p className="my-6 text-base">
                  {["Troque o filtro a cada", "três meses, ou antes se a", "luz de aviso acender."].map((line) => (
                    <span key={line} className="relative block w-fit px-1 text-mark-ink">
                      <span data-sweep className="absolute inset-0 origin-left bg-mark" />
                      <span className="relative">{line}</span>
                    </span>
                  ))}
                </p>
                <Lines count={6} />
              </div>
              <div data-reply className="relative -mt-6 ml-8 w-72 max-w-full rounded-2xl rounded-tl-md bg-cobalt p-5 text-white shadow-float lg:ml-40">
                <p className="text-lg font-semibold">A cada três meses, ou quando a luz acender.</p>
                <p className="mt-1 text-sm text-[#dbe2ff]">manual de exemplo, página 12</p>
              </div>
            </div>
          </div>
        </section>

        <section id="como-funciona" aria-labelledby="journey" className="px-5 pt-24 pb-12 md:px-8 lg:pt-36">
          <div className="relative mx-auto max-w-6xl">
            <h2 id="journey" data-reveal className="display max-w-md text-4xl md:text-6xl lg:absolute lg:top-0 lg:left-0">
              Do arquivo até a prova
            </h2>
            <div data-journey className="relative mt-14 lg:mt-0 lg:aspect-[1200/1560]">
              <Track d={track.wide} box="0 0 1200 1560" width={24} className="absolute inset-0 size-full overflow-visible max-lg:hidden" />
              <Track d={track.tall} box="0 0 100 664" width={13} className="absolute top-0 left-0 h-166 w-25 overflow-visible lg:hidden" />
              <ol>
                {STEPS.map(([title, text], i) => (
                  <li key={title} className="max-lg:relative max-lg:h-39 max-lg:pt-13 max-lg:pl-28 last:max-lg:h-44">
                    <span
                      data-node
                      style={{ "--x": `${STOPS[i].node[0]}%`, "--y": `${STOPS[i].node[1]}%` } as CSSProperties}
                      className={`absolute z-10 grid size-12 -translate-1/2 place-items-center rounded-full bg-night font-bold text-white transition-[background-color,color,scale] duration-300 ease-out data-[ahead]:scale-75 data-[ahead]:bg-line data-[ahead]:text-muted max-lg:top-19 lg:top-(--y) lg:left-(--x) lg:size-16 lg:text-lg ${i % 2 ? "max-lg:left-[78px]" : "max-lg:left-[22px]"}`}
                    >
                      {i + 1}
                    </span>
                    <div data-reveal className={`lg:absolute lg:w-88 ${STOPS[i].text}`}>
                      <p className="display text-2xl lg:text-4xl">{title}</p>
                      <p className="mt-1.5 text-muted lg:mt-3 lg:text-lg">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section data-scene id="permissao" aria-labelledby="control" className="scroll-mt-24 px-3 py-16 md:px-6 lg:py-24">
          <div className="mx-auto grid max-w-7xl items-center gap-12 rounded-3xl bg-surface p-3 shadow-lift lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-0">
            <div data-reveal className="min-w-0 px-4 pt-8 md:px-12 lg:py-16 lg:pr-16">
              <h2 id="control" className="display text-4xl md:text-6xl">
                Nada é lido sem a sua permissão
              </h2>
              <p className="mt-6 max-w-lg text-lg text-muted">
                Antes de cada envio, você decide se a IA pode ler o arquivo. Seus PDFs ficam só na sua
                conta, e excluir um documento apaga também os trechos citados.
              </p>
              <p className="mt-4 max-w-lg text-muted">Experimente o pedido: aqui ele não envia nada.</p>
            </div>
            <div className="relative isolate grid min-h-120 min-w-0 grid-cols-[minmax(0,1fr)] place-items-center overflow-clip rounded-[1.875rem] bg-cobalt p-5 lg:min-h-160">
              <div aria-hidden data-drift={150} className="absolute top-8 left-[6%] -z-10 h-60 w-45 -rotate-12 rounded-xl shadow-float">
                <Poster {...KINDS[1]} className="h-full w-full" />
              </div>
              <div aria-hidden data-drift={-120} className="absolute right-[5%] bottom-6 -z-10 h-64 w-48 rotate-12 rounded-xl shadow-float">
                <Poster tone={NAVY} sign="§" className="h-full w-full" />
              </div>
              <div className="w-full max-w-[360px]">
                <AgentGate
                  title="Ler este PDF?"
                  description="O Nexus vai enviar o texto de “contrato.pdf” à IA para responder às suas perguntas."
                  decision={gate}
                  onDecision={setGate}
                  width={360}
                  folderColor="#5f74ff"
                  surfaceColor="var(--surface)"
                  color="var(--ink)"
                />
              </div>
            </div>
          </div>
        </section>

        <section data-scene aria-labelledby="start" className="px-5 pt-24 pb-28 text-center lg:pt-32 lg:pb-40">
          <div className="relative mx-auto max-w-4xl">
            <h2 id="start" data-letters className="display letters text-[min(3.75rem,15vw)] md:text-8xl lg:text-9xl">
              Comece
              <br />
              com um PDF
            </h2>
            <p className="mx-auto mt-6 mb-9 max-w-md text-lg text-muted">
              Até 10 MB e 200 páginas, com texto selecionável.
            </p>
            <Actions center />
          </div>
        </section>
      </main>

      <footer data-scene className="cobalt overflow-clip rounded-t-3xl bg-canvas px-5 pt-10 pb-8 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-sm text-muted">
          <Wordmark className="text-xl text-ink" />
          <p>{PRIVACY_NOTICE}</p>
        </div>
        {/* o nome fecha a página, subindo de trás do rodapé */}
        <p aria-hidden data-close className="display -mb-[5vw] pt-10 text-center text-[24vw] leading-[0.9] whitespace-nowrap select-none">
          Nexus AI
        </p>
      </footer>
    </div>
  );
}
