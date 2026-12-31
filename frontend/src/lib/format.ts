const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export const formatDate = (iso: string) => date.format(new Date(iso));

const clock = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short" });
const day = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const fullDay = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" });

/** Data curta, para listas: "hoje às 14:00", "30 de dez. às 14:00", "30 de dez. de 2025". */
export function formatWhen(iso: string, now = new Date()) {
  const at = new Date(iso);
  const when = period(iso, now);
  if (when === "Hoje" || when === "Ontem") return `${when.toLowerCase()} às ${clock.format(at)}`;
  return at.getFullYear() === now.getFullYear()
    ? `${day.format(at)} às ${clock.format(at)}`
    : fullDay.format(at);
}

/** A cota vira à meia-noite UTC; aqui, na hora de quem está lendo. */
export const quotaReset = (now = new Date()) => clock.format(new Date(now).setUTCHours(24, 0, 0, 0));

/** Em que bloco da lista de conversas a data cai. */
export function period(iso: string, now = new Date()) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const days = Math.ceil((midnight - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Hoje";
  if (days === 1) return "Ontem";
  return days <= 7 ? "Últimos 7 dias" : "Mais antigas";
}

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`
    : `${number.format(bytes / 1024 / 1024)} MB`;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
