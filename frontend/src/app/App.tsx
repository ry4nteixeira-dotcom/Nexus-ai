import { BackendGate } from "./BackendGate";

export function App() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[17rem_1fr]">
      <aside className="bg-navy px-6 py-6 text-surface md:py-10">
        <p className="font-display text-2xl">NEXUS AI</p>
        <p className="mt-1 text-sm text-lavender">Knowledge, connected.</p>
      </aside>
      <main className="px-6 py-10 md:px-16 md:py-24">
        <h1 className="max-w-xl font-display text-4xl leading-tight md:text-5xl">
          Pergunte aos seus documentos e confira a página de onde veio a resposta.
        </h1>
        <div className="mt-10">
          <BackendGate>
            <p className="max-w-md">
              Servidor conectado. Cadastro e biblioteca chegam na próxima etapa.
            </p>
          </BackendGate>
        </div>
      </main>
    </div>
  );
}
