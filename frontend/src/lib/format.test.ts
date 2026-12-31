import { expect, it } from "vitest";
import { formatWhen, period } from "./format";

it("agrupa as conversas pelo dia em que aconteceram, não por blocos de 24 horas", () => {
  const now = new Date(2026, 11, 31, 9);
  const at = (day: number, hour: number) => period(new Date(2026, 11, day, hour).toISOString(), now);
  expect(at(31, 0)).toBe("Hoje");
  expect(at(30, 23)).toBe("Ontem");
  expect(at(30, 0)).toBe("Ontem");
  expect(at(24, 10)).toBe("Últimos 7 dias");
  expect(at(10, 10)).toBe("Mais antigas");
});

it("encurta a data conforme a distância", () => {
  const now = new Date(2026, 11, 31, 9);
  const at = (...when: [number, number, number, number]) => formatWhen(new Date(...when).toISOString(), now);
  expect(at(2026, 11, 31, 8)).toBe("hoje às 08:00");
  expect(at(2026, 11, 30, 14)).toBe("ontem às 14:00");
  expect(at(2026, 2, 5, 14)).toBe("5 de mar. às 14:00");
  expect(at(2025, 2, 5, 14)).toBe("5 de mar. de 2025");
});
