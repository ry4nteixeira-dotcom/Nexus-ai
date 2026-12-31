import { api } from "./api/client";

/** A aba é aberta já no clique, para o navegador não bloquear como pop-up. */
export async function openDocument(documentId: string, page?: number) {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  try {
    const { url } = await api<{ url: string }>(`/documents/${documentId}/file-url`);
    const target = page ? `${url}#page=${page}` : url;
    if (tab) tab.location.href = target;
    else window.location.href = target;
  } catch (error) {
    tab?.close();
    throw error;
  }
}
