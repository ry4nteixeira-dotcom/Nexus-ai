import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import AgentGate from "../../components/AgentGate";
import { buttonClass, PRIVACY_NOTICE, Wordmark } from "../../components/ui";
import { checkHealth } from "../../lib/api/health";
import { Demo } from "./Demo";
import { useParallax } from "./useParallax";

const STEPS = [
  ["Você envia o PDF", "Contrato, política, manual ou proposta, com texto selecionável."],
  ["O Nexus separa por página", "Cada trecho guarda de qual página saiu."],
  ["A pergunta encontra o trecho", "O texto que responde é marcado na própria página."],
  ["A resposta chega com a prova", "Um clique abre o PDF na página citada."],
];

const KINDS = [
  { kind: "Contrato", ask: "Quando vence a primeira parcela?", drift: 190, place: "lg:mt-8" },
  { kind: "Política interna", ask: "Quem aprova uma viagem?", drift: 60, place: "lg:mt-28" },
  { kind: "Manual", ask: "Com que frequência trocar o filtro?", drift: 240, place: "lg:mt-0" },
  { kind: "Proposta", ask: "O que não está incluído no preço?", drift: 110, place: "lg:mt-20" },
];

const MANIFESTO =
  "Toda resposta precisa de uma prova. O Nexus lê seus documentos, encontra o trecho e mostra a página. Se a prova não existe, ele diz que não encontrou.";

/** Linhas de texto desenhadas: a folha sugere conteúdo sem inventar um. */
const Lines = ({ count }: { count: number }) => (
  <div aria-hidden className="space-y-2.5">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} className="h-1.5 rounded-full bg-line" style={{ width: `${[100, 92, 97, 64][i % 4]}%` }} />
    ))}
  </div>
);

function Shapes() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element || !window.matchMedia) return;
    let dispose: (() => void) | undefined;
    let gone = false;
    import("./shapes")
      .then(({ mountShapes }) => {
        if (!gone) dispose = mountShapes(element);
      })
      .catch(() => {});
    return () => {
      gone = true;
      dispose?.();
    };
  }, []);
  return <div ref={host} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-dvh" />;
}

const Actions = ({ dark = false }: { dark?: boolean }) => (
  <div className="flex flex-wrap justify-center gap-3">
    <Link to="/cadastro" className={`${buttonClass()} px-6! text-base!`}>
      Criar conta grátis
    </Link>
    <Link to="/entrar" className={`${buttonClass("quiet")} px-6! text-base! ${dark ? "text-white" : ""}`}>
      Já tenho conta
    </Link>
  </div>
);

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  const [gate, setGate] = useState<"allow" | "deny" | null>(null);
  useParallax(root);
  // o servidor gratuito dorme: acorda enquanto a pessoa lê
  useEffect(() => void checkHealth(), []);

  return (
    <div ref={root} className="overflow-x-clip">
      <header className="fixed inset-x-0 top-0 z-30 px-3 pt-3 md:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between rounded-2xl border border-line bg-surface py-2 pr-2 pl-4 shadow-lift">
          <Wordmark />
          <Link to="/entrar" className={buttonClass("quiet")}>
            Entrar
          </Link>
        </div>
      </header>

      <main>
        <div
          data-hero
          data-scene
          className="relative bg-[radial-gradient(70%_60%_at_85%_10%,#d9d0ff_0%,transparent_70%),radial-gradient(60%_55%_at_8%_45%,#cfdcff_0%,transparent_70%)] px-5 pt-28 pb-20 md:px-8 md:pt-36 lg:pb-32"
        >
          <Shapes />
          <div data-hero-copy className="relative mx-auto max-w-3xl text-center">
            <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.035em] md:text-6xl">
              Pergunte aos seus PDFs. Confira na página.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-balance text-muted">
              Cada resposta vem com o trecho do documento e a página de onde ele saiu.
            </p>
            <div className="mt-8">
              <Actions />
            </div>
          </div>
          <div className="relative mx-auto mt-14 max-w-5xl perspective-[1400px] md:mt-16">
            <div data-hero-window>
              <Demo />
            </div>
          </div>
        </div>

        <section data-scene aria-label="O que o Nexus promete" className="relative overflow-clip px-5 py-28 md:px-8 lg:py-56">
          <div aria-hidden data-drift={340} className="absolute top-[16%] left-[3%] h-72 w-52 -rotate-12 rounded-xl border border-line bg-surface p-6 shadow-lift max-lg:top-[2%] max-lg:-left-6 max-lg:h-28 max-lg:w-20 max-lg:p-3">
            <Lines count={12} />
          </div>
          <div aria-hidden data-drift={130} className="absolute right-[4%] bottom-[14%] h-56 w-40 rotate-12 rounded-xl bg-[#cfc8ff] p-5 shadow-lift [--line:#b3a8f7] max-lg:-right-6 max-lg:bottom-[2%] max-lg:h-28 max-lg:w-20 max-lg:overflow-hidden max-lg:p-3">
            <Lines count={10} />
          </div>
          <p
            data-manifesto
            className="relative mx-auto max-w-3xl text-center text-2xl leading-snug font-bold tracking-tight md:text-[2.75rem] md:leading-[1.25]"
          >
            {MANIFESTO.split(" ").map((word, i) => (
              <span key={i}>
                <span data-word>{word}</span>{" "}
              </span>
            ))}
          </p>
        </section>

        <section
          data-journey
          data-scene
          aria-labelledby="journey"
          className="night relative overflow-clip bg-canvas px-5 py-20 md:px-8 lg:h-dvh lg:min-h-[640px] lg:py-0"
        >
          <div className="mx-auto grid h-full max-w-6xl items-center gap-12 lg:grid-cols-[24rem_minmax(0,1fr)]">
            <div className="relative z-10">
              <h2 id="journey" data-reveal className="text-3xl leading-tight font-bold tracking-tight md:text-4xl">
                Do arquivo até a prova
              </h2>
              <ol className="mt-8 space-y-6">
                {STEPS.map(([title, text], i) => (
                  <li key={title} data-step className="flex gap-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-action text-sm font-bold text-action-ink">
                      {i + 1}
                    </span>
                    <div>
                      <p className="font-semibold">{title}</p>
                      <p className="mt-1 text-muted">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div aria-hidden className="relative h-112 perspective-[1300px] transform-3d lg:h-full">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  data-sheet
                  className={`absolute top-1/2 left-1/2 -mt-48 -ml-34 h-96 w-68 rounded-lg p-7 text-left shadow-2xl ${i === 0 ? "z-10 bg-white" : "bg-[#d9d6f5] max-lg:hidden"}`}
                >
                  {i === 0 ? (
                    <div className="text-sm leading-relaxed text-mark-ink [--line:#e2e2f3]">
                      <p className="mb-4 font-bold">Cláusula 4. Do pagamento</p>
                      <Lines count={4} />
                      <p className="my-5">
                        {["O pagamento da fatura", "mensal será efetuado em", "até trinta dias."].map((line) => (
                          <span key={line} className="relative block w-fit px-1">
                            <span data-sweep className="absolute inset-0 origin-left bg-mark" />
                            <span className="relative">{line}</span>
                          </span>
                        ))}
                      </p>
                      <Lines count={6} />
                    </div>
                  ) : (
                    <div className="[--line:#b9b4e6]">
                      <Lines count={16} />
                    </div>
                  )}
                </div>
              ))}
              <div
                data-reply
                className="absolute bottom-0 left-1/2 z-20 w-72 -translate-x-1/2 rounded-2xl rounded-tl-sm bg-action p-5 text-action-ink shadow-2xl lg:bottom-[14%] lg:ml-24"
              >
                <p className="font-semibold">Em até trinta dias após a emissão.</p>
                <p className="mt-2 text-sm text-action-ink/80">contrato de exemplo, página 2</p>
              </div>
            </div>
          </div>
        </section>

        <section data-scene aria-labelledby="kinds" className="relative px-5 pt-24 pb-16 md:px-8 lg:pt-36 lg:pb-10">
          <h2
            data-reveal
            id="kinds"
            className="mx-auto max-w-3xl text-center text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] md:text-6xl"
          >
            Feito para o documento que ninguém quer reler
          </h2>
          <ul className="mx-auto mt-14 grid max-w-6xl grid-cols-2 gap-4 lg:mt-36 lg:grid-cols-4 lg:gap-6">
            {KINDS.map(({ kind, ask, drift, place }) => (
              <li key={kind} data-drift={drift} className={place}>
                <div
                  data-reveal
                  data-depth={drift / 8}
                  className="flex min-h-64 flex-col rounded-2xl border border-line bg-surface p-5 shadow-[0_30px_60px_-30px_rgb(48_34_140/0.4)] md:min-h-80 md:p-6"
                >
                  <h3 className="mb-5 font-bold">{kind}</h3>
                  <Lines count={5} />
                  <p className="mt-auto rounded-xl rounded-br-sm bg-tint p-3 text-sm font-semibold">{ask}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section data-scene aria-labelledby="control" className="bg-surface px-5 py-20 md:px-8 lg:py-32">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div data-reveal className="relative min-w-0">
              <h2 id="control" className="text-3xl leading-tight font-bold tracking-tight md:text-5xl">
                Nada é lido sem a sua permissão
              </h2>
              <p className="mt-5 max-w-lg text-lg text-muted">
                Antes de cada envio, você decide se a IA pode ler o arquivo. Seus PDFs ficam só na sua
                conta, e excluir um documento apaga também os trechos citados.
              </p>
              <p className="mt-5 max-w-lg text-muted">Experimente o pedido: aqui ele não envia nada.</p>
            </div>
            <div className="relative grid min-h-96 min-w-0 grid-cols-[minmax(0,1fr)] place-items-center rounded-3xl bg-tint p-5">
              <div aria-hidden data-drift={150} className="absolute top-10 left-[8%] h-52 w-40 -rotate-12 rounded-xl bg-surface p-5 shadow-lift">
                <Lines count={9} />
              </div>
              <div aria-hidden data-drift={-120} className="absolute right-[7%] bottom-6 h-56 w-44 rotate-12 rounded-xl bg-[#cfc8ff] p-5 shadow-lift [--line:#b3a8f7]">
                <Lines count={10} />
              </div>
              <div data-depth={14} className="relative w-full max-w-[360px]">
                <AgentGate
                  title="Ler este PDF?"
                  description="O Nexus vai enviar o texto de “contrato.pdf” à IA para responder às suas perguntas."
                  decision={gate}
                  onDecision={setGate}
                  width={360}
                  folderColor="#8b7bff"
                  surfaceColor="var(--surface)"
                  color="var(--ink)"
                />
              </div>
            </div>
          </div>
        </section>

        <section data-scene aria-labelledby="start" className="night relative overflow-clip bg-canvas px-5 pt-28 pb-16 text-center md:px-8 lg:pt-44 lg:pb-24">
          <div aria-hidden data-drift={190} className="absolute top-[12%] left-[6%] h-64 w-48 -rotate-12 rounded-xl bg-surface p-6 max-md:hidden">
            <Lines count={11} />
          </div>
          <div aria-hidden data-drift={320} className="absolute right-[7%] bottom-[8%] h-72 w-52 rotate-12 rounded-xl bg-action p-6 [--line:#8272f0] max-md:hidden">
            <Lines count={12} />
          </div>
          <div data-reveal className="relative mx-auto max-w-2xl">
            <h2 id="start" className="text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] md:text-6xl">
              Comece com um PDF
            </h2>
            <p className="mx-auto mt-5 mb-8 max-w-md text-lg text-muted">
              Até 10 MB e 200 páginas, com texto selecionável.
            </p>
            <Actions dark />
          </div>
        </section>
      </main>

      <footer data-scene className="night overflow-clip bg-canvas px-5 pb-8 md:px-8">
        {/* o nome fecha a página, subindo de trás do rodapé */}
        <p
          aria-hidden
          data-close
          className="mx-auto max-w-6xl text-center text-[21vw] leading-[0.95] font-extrabold tracking-[-0.05em] whitespace-nowrap text-surface select-none xl:text-[17rem]"
        >
          Nexus AI
        </p>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 relative border-t border-line bg-canvas pt-8 text-sm text-muted">
          <Wordmark className="text-base text-ink" />
          <p>{PRIVACY_NOTICE}</p>
        </div>
      </footer>
    </div>
  );
}
