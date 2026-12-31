import { expect, test, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

const pdf = fileURLToPath(new URL("contrato.pdf", import.meta.url));

async function noSidewaysScroll(page: Page) {
  // o menu também precisa caber inteiro, sem rolagem escondida
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll("nav ul")].some((ul) => ul.scrollWidth > ul.clientWidth),
  );
  expect(hidden, `menu cortado em ${page.url()}`).toBe(false);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `rolagem lateral em ${page.url()}`).toBeLessThanOrEqual(0);
}

test("cadastro, upload, pergunta com fonte, abrir a página e excluir", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("console", (m) => {
    // o 401 da primeira visita (ainda sem sessão) é esperado
    if (m.type() === "error" && !m.text().includes("401")) problems.push(m.text());
  });
  page.on("pageerror", (e) => problems.push(e.message));
  const shot = async (name: string) => {
    await page.waitForTimeout(1000); // fim das animações, para a captura
    const path = `test-results/shots/${info.project.name}-${name}.png`;
    await page.screenshot({ path, fullPage: true });
  };

  const headers = (await page.goto("/"))!.headers();
  expect(headers["content-security-policy"]).toContain("form-action 'self'");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
  await expect(page.getByRole("heading", { name: /Pergunte aos seus PDFs/ })).toBeVisible();
  await noSidewaysScroll(page);
  await page.getByRole("link", { name: "Criar conta grátis" }).first().click();
  await noSidewaysScroll(page);
  await shot("cadastro");
  await page.getByLabel("Nome").fill("Marina");
  const email = `marina-${info.project.name}-${Date.now()}@example.com`;
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("frase-longa-123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Olá, Marina" })).toBeVisible();

  await page.reload(); // a sessão continua
  await expect(page.getByRole("heading", { name: "Olá, Marina" })).toBeVisible();

  await page.getByRole("link", { name: "Biblioteca", exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles(pdf);
  await expect(page.getByText("Ler este PDF?")).toBeVisible();
  await noSidewaysScroll(page);
  await shot("permissao");
  await page.getByRole("button", { name: "Permitir" }).click();
  await expect(page.getByRole("main").getByText("Pronto", { exact: true })).toBeVisible({ timeout: 20_000 });
  await noSidewaysScroll(page);
  await shot("biblioteca");

  await page.getByRole("link", { name: "Perguntar", exact: true }).click();
  await page.getByLabel("Sua pergunta").fill("Quando o pagamento da fatura mensal é efetuado?");
  await page.getByRole("button", { name: "Perguntar" }).click();
  const marker = page.getByRole("button", { name: "Fonte 1" });
  await expect(marker).toBeVisible({ timeout: 20_000 });
  if (info.project.name === "celular") {
    await marker.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("contrato.pdf")).toBeVisible();
    await page.waitForTimeout(400); // fim da animação, para a captura
    await shot("fonte");
    await sheet.getByRole("button", { name: "Fechar" }).click();
    await expect(sheet).toBeHidden();
  }
  await expect(page.getByRole("complementary", { name: "Fontes" })).toContainText("trinta dias");
  await noSidewaysScroll(page);
  await shot("chat");

  const opened = page.waitForEvent("popup");
  const download = page.waitForResponse(/file-url/);
  await page.getByRole("button", { name: "Abrir na página 2" }).first().click();
  const { url } = await (await download).json();
  await (await opened).close();
  const file = await page.request.get(url);
  expect(file.headers()["content-type"]).toBe("application/pdf");

  await page.getByRole("link", { name: "Início", exact: true }).click();
  await expect(page.getByText("Você tem 1 documento pronto para perguntas.")).toBeVisible();
  await noSidewaysScroll(page);
  await shot("inicio");

  await page.getByRole("link", { name: "Configurações" }).click();
  await noSidewaysScroll(page);
  await shot("configuracoes");

  await page.getByRole("link", { name: "Biblioteca", exact: true }).click();
  await page.getByRole("main").getByRole("link", { name: "contrato.pdf" }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await noSidewaysScroll(page);
  await page.getByRole("dialog").getByRole("button", { name: "Excluir documento" }).click();
  await expect(page.getByText("Sua biblioteca está vazia")).toBeVisible();

  await page.getByRole("link", { name: "Perguntar", exact: true }).click();
  // no computador as conversas ficam na coluna ao lado
  if (info.project.name === "celular") await page.getByText("Conversas anteriores").click();
  await page.getByRole("main").getByRole("link", { name: /Quando o pagamento/ }).click();
  await expect(page.getByText("Documento excluído").first()).toBeAttached();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();

  // excluir a conta: depois disso o mesmo e-mail e senha não entram mais
  const signIn = async () => {
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill("frase-longa-123");
    await page.getByRole("button", { name: "Entrar" }).click();
  };
  await signIn();
  await page.getByRole("link", { name: "Configurações" }).click();
  await page.getByLabel("Senha, para confirmar").fill("frase-longa-123");
  await shot("excluir-conta");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
  await signIn();
  await expect(page.getByRole("alert")).toContainText("incorretos");
  expect(problems).toEqual([]);
});
