const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export const formatDate = (iso: string) => date.format(new Date(iso));

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`
    : `${number.format(bytes / 1024 / 1024)} MB`;

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
