// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Shell } from "../components/Shell";
import { Answer } from "../features/chat/Answer";
import { ChatPage } from "../features/chat/ChatPage";
import { DocumentPage } from "../features/library/DocumentPage";
import { LibraryPage } from "../features/library/LibraryPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { openDocument } from "../lib/openSource";
import { fakeApi, renderAt } from "../test/render";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { id: "u", name: "Marina", email: "m@e.com", is_demo: false };
const demo = { ...user, is_demo: true };
const failure = (message: string, status = 503) => () =>
  Response.json({ error: { code: "X", message } }, { status });
const doc = (extra: object = {}) => ({
  id: "d", filename: "contrato.pdf", status: "ready", error_code: null, page_count: 3,
  size_bytes: 2048, created_at: "2026-01-01T12:00:00Z", pages_without_text: 1, ...extra,
});
const documents = (...items: object[]) => () => Response.json({ items, total: items.length });
const pdfFile = (name = "a.pdf") => new File(["%PDF-"], name, { type: "application/pdf" });

/** Guarda o que foi enviado, para conferir o corpo. */
function api(table: Record<string, () => Response>) {
  const sent: { key: string; body: unknown }[] = [];
  const reply = fakeApi(table);
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
    sent.push({ key: `${init?.method ?? "GET"} ${input}`, body: init?.body });
    return reply(input, init);
  });
  return sent;
}

const library = (who = user) =>
  renderAt("/biblioteca", "/biblioteca", <LibraryPage user={who} />);
const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

describe("biblioteca", () => {
  it("envia o arquivo escolhido e mostra o motivo quando o servidor recusa", async () => {
    const sent = api({
      "GET /api/v1/documents": documents(),
      "POST /api/v1/documents": failure("Este arquivo já está na sua biblioteca.", 409),
    });
    library();
    await screen.findByText("Sua biblioteca está vazia");
    fireEvent.change(fileInput(), { target: { files: [pdfFile()] } });
    fireEvent.click(await screen.findByRole("button", { name: "Permitir" }));
    expect((await screen.findByRole("alert")).textContent).toContain("já está");
    expect(sent.some((c) => c.key.startsWith("POST") && c.body instanceof FormData)).toBe(true);
  });

  it("recusa na hora o que não é PDF, sem chamar o servidor", async () => {
    const sent = api({ "GET /api/v1/documents": documents() });
    library();
    await screen.findByText("Sua biblioteca está vazia");
    fireEvent.drop(screen.getByText("Sua biblioteca está vazia"), {
      dataTransfer: { files: [pdfFile("foto.png")] },
    });
    expect(screen.getByRole("alert").textContent).toBe("Envie um arquivo PDF.");
    expect(sent.every((c) => c.key.startsWith("GET"))).toBe(true);
  });

  it("mostra onde soltar enquanto o arquivo passa por cima", async () => {
    api({ "GET /api/v1/documents": documents(doc()) });
    library();
    const item = await screen.findByRole("link", { name: "contrato.pdf" });
    fireEvent.dragOver(item);
    expect(screen.getByText("Solte o PDF para enviar.")).toBeTruthy();
    fireEvent.dragLeave(item.closest("div")!.parentElement!);
    fireEvent.click(screen.getByRole("button", { name: "Enviar PDF" }));
  });

  it("procura pelo nome e avisa quando não acha", async () => {
    const sent = api({ "GET /api/v1/documents": documents() });
    library();
    await screen.findByText("Sua biblioteca está vazia");
    cleanup();
    renderAt("/biblioteca?q=zzz", "/biblioteca", <LibraryPage user={user} />);
    expect(await screen.findByText("Nenhum documento com esse nome.")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "a b" } });
    await waitFor(() => expect(sent.at(-1)!.key).toContain("q=a%20b"));
  });

  it("na demonstração não há como enviar", async () => {
    api({ "GET /api/v1/documents": documents(doc({ status: "failed" })) });
    library(demo);
    expect(await screen.findByText("Não foi possível processar este PDF.")).toBeTruthy();
    expect(fileInput()).toBeNull();
    expect(screen.queryByRole("button", { name: "Enviar PDF" })).toBeNull();
  });
});

const page = (who = user) =>
  renderAt("/biblioteca/d", "/biblioteca/:id", <DocumentPage user={who} />);

describe("documento", () => {
  it("tenta de novo e mostra por que não deu", async () => {
    api({
      "GET /api/v1/documents/d": () => Response.json(doc({ status: "failed" })),
      "POST /api/v1/documents/d/retry": failure("Muitas tentativas.", 429),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Tentar novamente" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Muitas tentativas.");
  });

  it("só exclui depois de confirmar", async () => {
    const sent = api({
      "GET /api/v1/documents/d": () => Response.json(doc()),
      "DELETE /api/v1/documents/d": () => new Response(null, { status: 204 }),
    });
    page();
    const button = await screen.findByRole("button", { name: "Excluir" });
    expect(screen.getByText(/1 página ficou de fora/)).toBeTruthy();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sent.some((c) => c.key.startsWith("DELETE"))).toBe(false);
    fireEvent.click(button);
    const dialog = screen.getByRole("dialog", { name: "Excluir contrato.pdf?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir documento" }));
    await waitFor(() => expect(sent.some((c) => c.key.startsWith("DELETE"))).toBe(true));
  });

  it("avisa quando não consegue abrir o PDF", async () => {
    const tab = { close: vi.fn(), location: { href: "" }, opener: {} };
    vi.stubGlobal("open", () => tab);
    api({
      "GET /api/v1/documents/d": () => Response.json(doc()),
      "GET /api/v1/documents/d/file-url": failure("Armazenamento indisponível."),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Abrir o PDF" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Armazenamento indisponível.");
    expect(tab.close).toHaveBeenCalled();
  });

  it("documento que não existe mostra o motivo", async () => {
    api({ "GET /api/v1/documents/d": failure("Recurso não encontrado.", 404) });
    page();
    expect((await screen.findByRole("alert")).textContent).toBe("Recurso não encontrado.");
    // insistir não adianta: a saída é voltar
    expect(screen.queryByRole("button", { name: "Tentar novamente" })).toBeNull();
    expect(screen.getByRole("link", { name: "Voltar à biblioteca" })).toBeTruthy();
  });
});

describe("dados do documento", () => {
  it("mostra páginas com texto e quando ficou pronto", async () => {
    api({ "GET /api/v1/documents/d": () => Response.json(doc({ processed_at: "2026-01-02T12:00:00Z" })) });
    page();
    expect(await screen.findByText("2 de 3")).toBeTruthy();
    expect(screen.getByText("Pronto desde")).toBeTruthy();
  });
});

describe("abrir na página", () => {
  const url = () => Response.json({ url: "https://arquivos.test/x.pdf" });

  it("usa a aba aberta no clique, já sem acesso à aplicação", async () => {
    const tab = { close: vi.fn(), location: { href: "" }, opener: {} };
    vi.stubGlobal("open", () => tab);
    api({ "GET /api/v1/documents/d/file-url": url });
    await openDocument("d", 2);
    expect(tab.location.href).toBe("https://arquivos.test/x.pdf#page=2");
    expect(tab.opener).toBeNull();
  });

  it("sem pop-up, abre na própria aba", async () => {
    const location = { href: "" };
    vi.stubGlobal("open", () => null);
    vi.spyOn(window, "location", "get").mockReturnValue(location as Location);
    api({ "GET /api/v1/documents/d/file-url": url });
    await openDocument("d");
    expect(location.href).toBe("https://arquivos.test/x.pdf");
    vi.restoreAllMocks();
  });
});

describe("configurações", () => {
  const settings = (who = user) =>
    renderAt("/configuracoes", "/configuracoes", <SettingsPage user={who} />);
  const type = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it("salva o nome", async () => {
    const sent = api({ "PATCH /api/v1/account": () => Response.json(user) });
    settings();
    type("Nome", "Mari");
    fireEvent.click(screen.getByRole("button", { name: "Salvar nome" }));
    expect(await screen.findByText("Nome salvo.")).toBeTruthy();
    expect(sent[0].body).toBe('{"name":"Mari"}');
  });

  it("troca a senha e limpa os campos", async () => {
    api({ "POST /api/v1/account/password": () => new Response(null, { status: 204 }) });
    settings();
    type("Senha atual", "antiga-antiga");
    type("Nova senha", "nova-frase-longa");
    fireEvent.click(screen.getByRole("button", { name: "Alterar senha" }));
    expect(await screen.findByText("Senha alterada.")).toBeTruthy();
    expect((screen.getByLabelText("Senha atual") as HTMLInputElement).value).toBe("");
  });

  it("exclui a conta com a senha e volta para a entrada", async () => {
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ assign } as unknown as Location);
    const sent = api({ "POST /api/v1/account/delete": () => new Response(null, { status: 204 }) });
    settings();
    type("Senha, para confirmar", "frase-longa-123");
    fireEvent.click(screen.getByRole("button", { name: "Excluir minha conta" }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
    expect(sent[0].body).toBe('{"password":"frase-longa-123"}');
    vi.restoreAllMocks();
  });

  it("mostra por que a conta não foi excluída", async () => {
    api({ "POST /api/v1/account/delete": failure("A senha está incorreta.", 401) });
    settings();
    type("Senha, para confirmar", "errada");
    fireEvent.click(screen.getByRole("button", { name: "Excluir minha conta" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A senha está incorreta.");
  });

  it("na demonstração não exclui a conta", () => {
    settings(demo);
    expect(screen.queryByRole("button", { name: "Excluir minha conta" })).toBeNull();
  });

  it("na demonstração não troca nome nem senha", () => {
    settings(demo);
    expect(screen.queryByRole("button", { name: "Salvar nome" })).toBeNull();
    expect(screen.queryByLabelText("Nova senha")).toBeNull();
  });
});

describe("sair", () => {
  it("encerra a sessão e volta para a entrada", async () => {
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ assign } as unknown as Location);
    const sent = api({ "POST /api/v1/auth/logout": () => new Response(null, { status: 204 }) });
    renderAt("/", "/", <Shell user={user}>conteúdo</Shell>);
    // um no menu lateral, outro na barra do celular; o CSS mostra só um
    fireEvent.click(screen.getAllByRole("button", { name: "Sair" })[0]);
    await waitFor(() => expect(assign).toHaveBeenCalledWith("/entrar"));
    expect(sent.map((s) => s.key)).toContain("POST /api/v1/auth/logout");
    vi.restoreAllMocks();
  });
});

describe("trocar de seção", () => {
  it("abre a nova tela do topo", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    api({});
    renderAt("/chat", "*", <Shell user={user}>conteúdo</Shell>);
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole("link", { name: "Configurações" })[0]);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    vi.restoreAllMocks();
  });
});

describe("fontes da resposta", () => {
  const message = {
    id: "m", role: "assistant" as const, content: "Trinta dias [1]. Ver [9].", answerable: true,
    created_at: "", sources: [{
      position: 1, deleted: false, document_id: "d", document_name: "contrato.pdf",
      page_number: 2, excerpt: "em até trinta dias",
    }],
  };

  it("destaca a nota do número e fecha a gaveta", async () => {
    const open = vi.fn();
    renderAt("/", "/", <Answer message={message} onOpen={open} />);
    const marker = screen.getByRole("button", { name: "Fonte 1" });
    const note = screen.getByRole("listitem");
    fireEvent.mouseEnter(marker);
    expect(note.dataset.active).toBe("true");
    fireEvent.mouseLeave(marker);
    fireEvent.focus(marker);
    fireEvent.blur(marker);
    expect(note.dataset.active).toBe("false");
    expect(screen.getByText(/Ver \[9\]/)).toBeTruthy();
    fireEvent.click(marker);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(marker);
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Abrir na página 2" }));
    expect(open).toHaveBeenCalledWith(message.sources[0]);
  });
});

describe("recusa", () => {
  it("diz o que tentar em seguida", () => {
    const message = {
      id: "m", role: "assistant" as const, content: "Não encontrei evidências suficientes nos seus documentos.",
      answerable: false, created_at: "", sources: [],
    };
    renderAt("/", "/", <Answer message={message} onOpen={() => {}} />);
    expect(screen.getByText(/um termo que apareça no texto/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver documentos" }).getAttribute("href")).toBe("/biblioteca");
  });
});

describe("folhas em Perguntar", () => {
  it("avisa quando há mais documentos prontos do que folhas", async () => {
    api({
      "GET /api/v1/documents": documents(...["a", "b", "c", "d"].map((id) => doc({ id, filename: `${id}.pdf` }))),
      "GET /api/v1/conversations": documents(),
    });
    renderAt("/chat", "/chat", <ChatPage user={user} />);
    expect(await screen.findByText(/Mais 1 documento/)).toBeTruthy();
  });
});

describe("chat", () => {
  const answered = {
    id: "c", title: "Prazo", messages: [
      { id: "q", role: "user", content: "Qual o prazo?", sources: [] },
      { id: "r", role: "assistant", content: "Trinta dias [1].", sources: [{
        position: 1, deleted: false, document_id: "d", document_name: "contrato.pdf",
        page_number: 2, excerpt: "trinta dias" }] },
    ],
  };
  const table = {
    "GET /api/v1/documents": documents(doc()),
    "GET /api/v1/conversations": () =>
      Response.json({ items: [{ id: "c", title: "Prazo" }], total: 1 }),
    "GET /api/v1/conversations/c": () => Response.json(answered),
  };

  it("avisa quando não consegue abrir a fonte", async () => {
    vi.stubGlobal("open", () => ({ close: vi.fn(), location: { href: "" }, opener: {} }));
    api({ ...table, "GET /api/v1/documents/d/file-url": failure("Armazenamento indisponível.") });
    renderAt("/chat/c", "/chat/:id", <ChatPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Abrir na página 2" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Armazenamento indisponível.");
  });

  it("excluir a conversa pede confirmação e apaga", async () => {
    const sent = api({
      ...table,
      "DELETE /api/v1/conversations/c": () => new Response(null, { status: 204 }),
    });
    renderAt("/chat/c", "/chat/:id", <ChatPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir conversa" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Excluir conversa" }));
    await waitFor(() => expect(sent.some((c) => c.key.startsWith("DELETE"))).toBe(true));
  });
  it("escolhe documentos, usa sugestão, envia com Enter e abre a fonte", async () => {
    const tab = { close: vi.fn(), location: { href: "" }, opener: {} };
    vi.stubGlobal("open", () => tab);
    const sent = api({
      "GET /api/v1/documents": documents(doc()),
      "GET /api/v1/conversations": () => Response.json({ items: [], total: 0 }),
      "POST /api/v1/conversations": () => Response.json({ id: "c" }),
      "POST /api/v1/conversations/c/messages": failure("fora"),
    });
    renderAt("/chat", "/chat", <ChatPage />);
    const box = (await screen.findByLabelText("Sua pergunta")) as HTMLTextAreaElement;
    fireEvent.click(screen.getByRole("checkbox", { name: "contrato.pdf" }));
    expect(screen.getByText("Só contrato.pdf")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Há multas ou penalidades?" }));
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    fireEvent.keyDown(box, { key: "Enter" });
    await screen.findByRole("alert");
    const body = sent.find((c) => c.key.endsWith("/messages"))!.body as string;
    expect(JSON.parse(body)).toEqual({
      content: "Há multas ou penalidades?", document_ids: ["d"],
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "contrato.pdf" }));
    expect(screen.getByText("Todos os documentos")).toBeTruthy();
  });
});

describe("quando o servidor falha", () => {
  it("em Perguntar mostra o erro, não a falta de documentos, e tenta de novo", async () => {
    let up = false;
    api({
      "GET /api/v1/documents": () => (up ? documents(doc())() : failure("O servidor não respondeu.")()),
      "GET /api/v1/conversations": documents(),
    });
    renderAt("/chat", "/chat", <ChatPage user={user} />);
    expect((await screen.findByRole("alert")).textContent).toBe("O servidor não respondeu.");
    expect(screen.queryByText(/é preciso ter pelo menos um documento/)).toBeNull();
    up = true;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("button", { name: /^contrato\.pdf/ })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("na Biblioteca dá para tentar de novo", async () => {
    let up = false;
    api({ "GET /api/v1/documents": () => (up ? documents(doc())() : failure("Fora do ar.")()) });
    library();
    await screen.findByRole("alert");
    up = true;
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("link", { name: "contrato.pdf" })).toBeTruthy();
  });
});

it("perguntar sobre um documento leva a escolha para a tela de perguntas", async () => {
  const sent = api({
    "GET /api/v1/documents": documents(doc(), doc({ id: "e", filename: "outro.pdf" })),
    "GET /api/v1/conversations": documents(),
    "POST /api/v1/conversations": () => Response.json({ id: "n" }),
    "POST /api/v1/conversations/n/messages": failure("Fora do ar."),
  });
  renderAt({ pathname: "/chat", state: { document: "e" } }, "/chat", <ChatPage user={user} />);
  expect(await screen.findByText("Só outro.pdf")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Sua pergunta"), { target: { value: "prazo?" } });
  fireEvent.click(screen.getByRole("button", { name: "Perguntar" }));
  await waitFor(() => expect(sent.at(-1)!.body).toBe('{"content":"prazo?","document_ids":["e"]}'));
});
