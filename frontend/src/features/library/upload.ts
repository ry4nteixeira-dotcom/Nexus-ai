export const MAX_BYTES = 10 * 1024 * 1024;

/** Só antecipa a mensagem: quem decide é o servidor. */
export function fileProblem(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".pdf")) return "Envie um arquivo PDF.";
  if (file.size > MAX_BYTES) return "O arquivo excede 10 MB.";
  return null;
}
