import type { Document } from "../../lib/api/types";

/** As cores de um cartaz: fundo, letra e o sinal grande. Sempre na família do cobalto. */
export const TONES = [
  { paper: "#2338e6", type: "#ffffff", sign: "#5f74ff" },
  { paper: "#0a1232", type: "#ffffff", sign: "#2c3fcf" },
  { paper: "#c5d0ff", type: "#0a1232", sign: "#8699f5" },
  { paper: "#4c5fc9", type: "#ffffff", sign: "#8394ec" },
  { paper: "#e4e9fb", type: "#1c2dbd", sign: "#b3c0fa" },
] as const;
const SIGNS = ["§", "&", "¶", "?", "%", "”"];

/** O mesmo documento tem sempre a mesma capa, na lista, na estante e na conversa. */
export function coverOf(id: string) {
  let n = 7;
  for (const letter of id) n = (n * 31 + letter.charCodeAt(0)) >>> 0;
  return { tone: TONES[n % TONES.length], sign: SIGNS[(n >>> 5) % SIGNS.length] };
}

/** Toda capa é de um PDF: sem a extensão, sobra o nome que a pessoa reconhece. */
export const coverTitle = ({ filename }: Pick<Document, "filename">) => filename.replace(/\.pdf$/i, "");
