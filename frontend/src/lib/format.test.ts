import { expect, it } from "vitest";
import { period } from "./format";

it("agrupa as conversas pelo dia em que aconteceram, não por blocos de 24 horas", () => {
  const now = new Date(2026, 11, 31, 9);
  const at = (day: number, hour: number) => period(new Date(2026, 11, day, hour).toISOString(), now);
  expect(at(31, 0)).toBe("Hoje");
  expect(at(30, 23)).toBe("Ontem");
  expect(at(30, 0)).toBe("Ontem");
  expect(at(24, 10)).toBe("Últimos 7 dias");
  expect(at(10, 10)).toBe("Mais antigas");
});
