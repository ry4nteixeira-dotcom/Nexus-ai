import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Alert, Button, Field, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { User } from "../../lib/api/types";
import { forgetAccount } from "../../lib/known";

/** Título e explicação de um lado, formulário do outro; no celular, um embaixo do outro. */
function Section({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 border-t border-line pt-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:gap-12"
    >
      <div>
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        <p className="mt-1 max-w-prose text-sm text-muted">{about}</p>
      </div>
      <Panel>{children}</Panel>
    </section>
  );
}

const Done = ({ children }: { children: ReactNode }) => (
  <p role="status" className="rise-fast flex items-center gap-2 text-sm font-semibold text-ok">
    <CircleCheck size={18} aria-hidden className="shrink-0" />
    {children}
  </p>
);

export function SettingsPage({ user }: { user: User }) {
  const client = useQueryClient();
  const [name, setName] = useState(user.name);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");

  const rename = useMutation({
    mutationFn: () => api<User>("/account", { method: "PATCH", json: { name } }),
    onSuccess: (updated) => client.setQueryData(["me"], updated),
  });
  const password = useMutation({
    mutationFn: () =>
      api("/account/password", {
        method: "POST",
        json: { current_password: current, new_password: next },
      }),
    onSuccess: () => {
      setCurrent("");
      setNext("");
    },
  });
  const [confirm, setConfirm] = useState("");
  const remove = useMutation({
    mutationFn: () => api("/account/delete", { method: "POST", json: { password: confirm } }),
    // recarrega do zero: nada da conta fica na memória da aba
    onSuccess: () => {
      forgetAccount();
      window.location.assign("/entrar");
    },
  });
  const onSubmit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };

  return (
    <div className="max-w-4xl space-y-8">
      <PageTitle>Configurações</PageTitle>

      <Section title="Perfil" about="O nome aparece na saudação do Início e no menu.">
        <form onSubmit={onSubmit(() => rename.mutate())} className="space-y-4">
          <Field
            label="Nome"
            required
            readOnly={user.is_demo}
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Field label="E-mail" readOnly value={user.email} />
          <Alert>{rename.error && errorText(rename.error)}</Alert>
          {rename.isSuccess && <Done>Nome salvo.</Done>}
          {!user.is_demo && (
            <Button type="submit" disabled={rename.isPending}>
              Salvar nome
            </Button>
          )}
        </form>
      </Section>

      <Section title="Senha" about="Ao trocar a senha, as outras sessões são encerradas.">
        {user.is_demo ? (
          <p>Na conta de demonstração o nome e a senha não podem ser trocados.</p>
        ) : (
          <form onSubmit={onSubmit(() => password.mutate())} className="space-y-4">
            <Field
              label="Senha atual"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <Field
              label="Nova senha"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              hint="Pelo menos 10 caracteres."
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <Alert>{password.error && errorText(password.error)}</Alert>
            {password.isSuccess && <Done>Senha alterada.</Done>}
            <Button type="submit" disabled={password.isPending}>
              Alterar senha
            </Button>
          </form>
        )}
      </Section>

      {!user.is_demo && (
        <Section
          title="Excluir conta"
          about="Apaga seus documentos, conversas e dados de acesso. Não dá para desfazer. Cópias de segurança cifradas podem guardar os dados por até 30 dias."
        >
          <form onSubmit={onSubmit(() => remove.mutate())} className="space-y-4">
            <Field
              label="Senha, para confirmar"
              type="password"
              autoComplete="current-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <Alert>{remove.error && errorText(remove.error)}</Alert>
            <Button type="submit" variant="danger" disabled={remove.isPending}>
              {remove.isPending ? "Excluindo…" : "Excluir minha conta"}
            </Button>
          </form>
        </Section>
      )}
    </div>
  );
}
