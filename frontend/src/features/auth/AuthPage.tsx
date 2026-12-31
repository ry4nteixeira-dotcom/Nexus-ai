import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Alert, Button, Field, Logo, PRIVACY_NOTICE } from "../../components/ui";
import { SceneSlot } from "./SceneSlot";
import { api, errorText } from "../../lib/api/client";
import type { User } from "../../lib/api/types";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const client = useQueryClient();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const register = mode === "register";
  const submit = useMutation({
    mutationFn: () =>
      api<User>(register ? "/auth/register" : "/auth/login", {
        method: "POST",
        json: register ? form : { email: form.email, password: form.password },
      }),
    onSuccess: (user) => {
      // nada de outra conta fica em cache; "me" é atualizada, não removida, para a tela reagir
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      client.setQueryData(["me"], user);
    },
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit.mutate();
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[1.15fr_1fr]">
      <div className="relative isolate overflow-hidden bg-navy px-6 py-8 text-surface md:flex md:flex-col md:justify-between md:px-14 md:py-12">
        <SceneSlot />
        <div className="flex items-center gap-3">
          <Logo />
          <div>
            <p className="font-display text-2xl leading-none">NEXUS AI</p>
            <p className="mt-1 text-sm text-surface/65">Knowledge, connected.</p>
          </div>
        </div>
        <p className="mt-8 max-w-lg font-display text-3xl leading-tight md:mt-0 md:text-5xl">
          Pergunte aos seus documentos e confira a página de onde veio a resposta.
        </p>
      </div>
      <main className="px-5 py-8 md:flex md:flex-col md:items-center md:justify-center md:px-12">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-sm">
        <form onSubmit={onSubmit} className="space-y-4">
          <h1 className="text-2xl font-bold tracking-tight">{register ? "Criar conta" : "Entrar"}</h1>
          {register && (
            <Field
              label="Nome"
              autoComplete="name"
              required
              maxLength={80}
              value={form.name}
              onChange={set("name")}
            />
          )}
          <Field
            label="E-mail"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={set("email")}
          />
          <Field
            label="Senha"
            type="password"
            autoComplete={register ? "new-password" : "current-password"}
            required
            minLength={register ? 10 : 1}
            maxLength={128}
            hint={register ? "Pelo menos 10 caracteres." : undefined}
            value={form.password}
            onChange={set("password")}
          />
          <Alert>{submit.error && errorText(submit.error)}</Alert>
          <Button type="submit" className="w-full" disabled={submit.isPending}>
            {register ? "Criar conta" : "Entrar"}
          </Button>
          <p className="text-sm">
            {register ? "Já tem conta? " : "Ainda não tem conta? "}
            <Link
              to={register ? "/entrar" : "/cadastro"}
              className="text-blue-text underline underline-offset-4"
            >
              {register ? "Entrar" : "Criar conta"}
            </Link>
          </p>
          {register && <p className="text-sm text-graphite/75">{PRIVACY_NOTICE}</p>}
        </form>
        </div>
      </main>
    </div>
  );
}
