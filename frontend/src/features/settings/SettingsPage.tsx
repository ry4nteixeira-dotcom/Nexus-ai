import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Alert, Button, Field, PageTitle } from "../../components/ui";
import { api, errorText } from "../../lib/api/client";
import type { User } from "../../lib/api/types";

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
  const onSubmit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault();
    action();
  };

  return (
    <div className="max-w-md space-y-12">
      <PageTitle>Configurações</PageTitle>

      <form onSubmit={onSubmit(() => rename.mutate())} className="space-y-4">
        <Field
          label="Nome"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Field label="E-mail" readOnly value={user.email} />
        <Alert>{rename.error && errorText(rename.error)}</Alert>
        {rename.isSuccess && <p role="status">Nome salvo.</p>}
        <Button type="submit" disabled={rename.isPending}>
          Salvar nome
        </Button>
      </form>

      {user.is_demo ? (
        <p>Na conta de demonstração a senha não pode ser trocada.</p>
      ) : (
        <form onSubmit={onSubmit(() => password.mutate())} className="space-y-4">
          <h2 className="font-display text-2xl">Senha</h2>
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
          {password.isSuccess && <p role="status">Senha alterada.</p>}
          <Button type="submit" disabled={password.isPending}>
            Alterar senha
          </Button>
        </form>
      )}
    </div>
  );
}
