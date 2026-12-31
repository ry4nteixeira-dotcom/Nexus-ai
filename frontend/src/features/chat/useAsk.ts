import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router";
import { api } from "../../lib/api/client";
import type { Conversation, ConversationDetail, Document, Page } from "../../lib/api/types";
import { isPending } from "../library/status";

export const conversationQuery = (id: string | undefined) => ({
  queryKey: ["conversation", id],
  queryFn: () => api<ConversationDetail>(`/conversations/${id}`),
});

export function useDocuments() {
  return useQuery({
    queryKey: ["documents", "chat"],
    queryFn: () => api<Page<Document>>("/documents?limit=50"),
    // enquanto houver documento na fila, a tela descobre sozinha quando ficar pronto
    refetchInterval: (q) => (q.state.data?.items.some(isPending) ? 3000 : false),
  });
}

/** Rascunho, documentos escolhidos e envio. Sem conversa, cria uma e vai para ela. */
export function useAsk(id: string | undefined, ready: Document[]) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [draft, setDraft] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);

  const send = useMutation({
    mutationFn: async (content: string) => {
      const target = id ?? (await api<Conversation>("/conversations", { method: "POST" })).id;
      const picked = chosen.filter((c) => ready.some((d) => d.id === c));
      await api(`/conversations/${target}/messages`, {
        method: "POST",
        json: { content, document_ids: picked.length ? picked : null },
      });
      return target;
    },
    onSuccess: async (target, content) => {
      void client.invalidateQueries({ queryKey: ["conversations"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      // a resposta já está na tela quando o aviso de espera some
      if (id) await client.invalidateQueries({ queryKey: ["conversation", target] });
      else await client.prefetchQuery(conversationQuery(target));
      // só limpa quando a resposta chegou, e não apaga o que foi digitado depois
      setDraft((current) => (current.trim() === content ? "" : current));
      if (!id) navigate(`/chat/${target}`, { state: { fresh: true } });
    },
  });

  return { draft, setDraft, chosen, setChosen, send, ready };
}

export type Ask = ReturnType<typeof useAsk>;
