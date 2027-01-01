// @vitest-environment jsdom
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeApi, renderAt } from "../../test/render";
import { LibraryPage } from "./LibraryPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const user = { id: "u", name: "Marina", email: "m@e.com", is_demo: false };

describe("LibraryPage", () => {
  it("com os envios do dia esgotados, explica e não deixa escolher arquivo", async () => {
    vi.stubGlobal(
      "fetch",
      fakeApi({
        "GET /api/v1/documents": () => Response.json({ items: [], total: 0 }),
        "GET /api/v1/dashboard": () =>
          Response.json({ quota: { uploads: { used: 5, limit: 5 } } }),
      }),
    );
    const { container } = renderAt("/", "/", <LibraryPage user={user} />);
    expect(
      await screen.findByText("Você usou os 5 envios de hoje. Reinicia às 00h UTC."),
    ).toBeTruthy();
    expect(container.querySelector<HTMLInputElement>('input[type="file"]')!.disabled).toBe(true);
  });
});
