import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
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
export function useAsk(id: string | undefined, ready: Document[], start: string[] = []) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [draft, setDraft] = useState("");
  const [chosen, setChosen] = useState<string[]>(start);
  // de qual conversa saiu a pergunta em andamento (indefinido: uma conversa nova)
  const [origin, setOrigin] = useState<string>();
  // onde a pessoa está agora; null quando saiu da tela
  const current = useRef<string | null | undefined>(id);
  useEffect(() => {
    current.current = id;
    return () => {
      current.current = null;
    };
  }, [id]);

  const send = useMutation({
    mutationFn: async (content: string) => {
      const target = id ?? (await api<Conversation>("/conversations", { method: "POST" })).id;
      // antes de a lista chegar, vale a escolha como está: o servidor confere
      const picked = ready.length ? chosen.filter((c) => ready.some((d) => d.id === c)) : chosen;
      await api(`/conversations/${target}/messages`, {
        method: "POST",
        json: { content, document_ids: picked.length ? picked : null },
      });
      return target;
    },
    onMutate: () => {
      setOrigin(id);
      // a pergunta já aparece na conversa: o campo fica livre
      setDraft("");
      return { from: id };
    },
    // a pergunta volta ao campo, sem apagar o que foi digitado depois
    onError: (_, content) =>
      setDraft((current) => [content, current.trim()].filter(Boolean).join("\n")),
    onSuccess: async (target, _, { from }) => {
      void client.invalidateQueries({ queryKey: ["conversations"] });
      void client.invalidateQueries({ queryKey: ["dashboard"] });
      // a resposta já está na tela quando o aviso de espera some
      if (from) await client.invalidateQueries({ queryKey: ["conversation", target] });
      else await client.prefetchQuery(conversationQuery(target));
      // só leva à conversa criada quem continua esperando numa conversa nova
      if (!from && current.current === undefined) {
        navigate(`/chat/${target}`, { state: { fresh: true } });
      }
    },
  });

  // a espera e o erro só aparecem na conversa de onde a pergunta saiu
  const here = origin === id;
  const pending = here && send.isPending;
  const error = here ? send.error : null;

  return { draft, setDraft, chosen, setChosen, send, pending, error, ready };
}

export type Ask = ReturnType<typeof useAsk>;
