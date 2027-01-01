// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { User } from "../../lib/api/types";
import { fakeApi, renderAt } from "../../test/render";
import { LibraryPage } from "./LibraryPage";

const json = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
const posts = vi.fn();

function open(id: string) {
  const { container } = renderAt("/", "/", <LibraryPage user={{ id, name: "A", is_demo: false } as User} />);
  return (name: string) =>
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], name, { type: "application/pdf" })] },
    });
}

beforeEach(() => {
  posts.mockClear();
  vi.stubGlobal(
    "fetch",
    fakeApi({
      "GET /api/v1/documents": () => json({ items: [], total: 0 }),
      "POST /api/v1/documents": () => {
        posts();
        return json({ id: "d1" });
      },
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("não envia nada antes da permissão nem quando ela é negada, e dá para desfazer", async () => {
  const pick = open("u1");
  pick("a.pdf");
  await screen.findByText("Ler este PDF?");
  fireEvent.click(screen.getByRole("button", { name: "Negar" }));
  await screen.findByText("Acesso negado");
  expect(posts).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Desfazer decisão" }));
  fireEvent.click(await screen.findByRole("button", { name: "Permitir" }));
  await waitFor(() => expect(posts).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText("Acesso permitido")).toBeNull());
  // "só desta vez": o próximo pergunta de novo
  pick("b.pdf");
  await screen.findByText("Ler este PDF?");
  expect(posts).toHaveBeenCalledTimes(1);
});

it("permitir na sessão vale para os próximos envios, só dessa conta", async () => {
  const pick = open("u2");
  pick("a.pdf");
  fireEvent.click(await screen.findByRole("radio", { name: "Nesta sessão" }));
  fireEvent.click(screen.getByRole("button", { name: "Permitir" }));
  await waitFor(() => expect(posts).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByText("Acesso permitido")).toBeNull());
  pick("b.pdf");
  await waitFor(() => expect(posts).toHaveBeenCalledTimes(2));
  expect(screen.queryByText("Ler este PDF?")).toBeNull();

  cleanup();
  open("u3")("c.pdf");
  await screen.findByText("Ler este PDF?");
  expect(posts).toHaveBeenCalledTimes(2);
});

it("com os envios do dia esgotados, explica e não deixa enviar", async () => {
  vi.stubGlobal(
    "fetch",
    fakeApi({
      "GET /api/v1/documents": () => json({ items: [], total: 0 }),
      "GET /api/v1/dashboard": () => json({ quota: { uploads: { used: 5, limit: 5 } } }),
    }),
  );
  const pick = open("u4");
  await screen.findByText(/Você usou os 5 envios de hoje. Renova às/);
  expect((screen.getByRole("button", { name: "Enviar PDF" }) as HTMLButtonElement).disabled).toBe(true);
  // soltar o arquivo na página também não passa
  pick("a.pdf");
  expect(screen.queryByText("Ler este PDF?")).toBeNull();
});
