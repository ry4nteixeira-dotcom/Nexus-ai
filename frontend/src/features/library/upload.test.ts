import { describe, expect, it } from "vitest";
import { fileProblem } from "./upload";

const file = (name: string, size: number) => ({ name, size }) as File;

describe("fileProblem", () => {
  it("avisa antes de enviar o que o servidor recusaria", () => {
    expect(fileProblem(file("a.pdf", 1000))).toBeNull();
    expect(fileProblem(file("A.PDF", 10 * 1024 * 1024))).toBeNull();
    expect(fileProblem(file("a.docx", 10))).toBe("Envie um arquivo PDF.");
    expect(fileProblem(file("a.pdf", 10 * 1024 * 1024 + 1))).toBe("O arquivo excede 10 MB.");
  });
});
