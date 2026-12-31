import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes, type InitialEntry } from "react-router";

// o jsdom não abre <dialog>; aqui basta o que os testes observam
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

export function renderAt(path: InitialEntry, pattern: string, element: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={pattern} element={element} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Responde por método e caminho; o que não estiver na tabela falha o teste. */
export function fakeApi(table: Record<string, () => Response | Promise<Response>>) {
  return (input: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${input.split("?")[0]}`;
    const reply = table[key];
    if (!reply) throw new Error(`chamada inesperada: ${key}`);
    return Promise.resolve(reply());
  };
}
