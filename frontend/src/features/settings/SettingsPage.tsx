import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Alert, Button, Field, PageTitle, Panel } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { User } from "../../lib/api/types";
import { forgetAccount } from "../../lib/known";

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
    <div className="max-w-xl space-y-6">
      <PageTitle>Configurações</PageTitle>

      <Panel title="Perfil">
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
          {rename.isSuccess && <p role="status">Nome salvo.</p>}
          {!user.is_demo && (
            <Button type="submit" disabled={rename.isPending}>
              Salvar nome
            </Button>
          )}
        </form>
      </Panel>

      <Panel title="Senha">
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
              hint="Pelo menos 10 caracteres. As outras sessões são encerradas."
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
            <Alert>{password.error && errorText(password.error)}</Alert>
            {password.isSuccess && (
              <p role="status">Senha alterada.</p>
            )}
            <Button type="submit" disabled={password.isPending}>
              Alterar senha
            </Button>
          </form>
        )}
      </Panel>

      {!user.is_demo && (
        <Panel title="Excluir conta">
          <form onSubmit={onSubmit(() => remove.mutate())} className="space-y-4">
            <p>
              Apaga seus documentos, conversas e dados de acesso. Não dá para desfazer. Cópias de
              segurança cifradas podem guardar os dados por até 30 dias.
            </p>
            <Field
              label="Senha, para confirmar"
              type="password"
              autoComplete="current-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <Alert>{remove.error && errorText(remove.error)}</Alert>
            <Button type="submit" disabled={remove.isPending}>
              {remove.isPending ? "Excluindo…" : "Excluir minha conta"}
            </Button>
          </form>
        </Panel>
      )}
    </div>
  );
}
