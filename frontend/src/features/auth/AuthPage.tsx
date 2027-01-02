import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Alert, Button, Field, PRIVACY_NOTICE, Wordmark } from "../../components/ui";
import { Layer, usePointer } from "./parallax";
import { FlowDiagram } from "./FlowDiagram";
import { SceneSlot } from "./SceneSlot";
import { useTitle } from "../../lib/useTitle";
import { api, errorText } from "../../lib/api/client";
import type { User } from "../../lib/api/types";

type Props = {
  mode: "login" | "register";
  /** o servidor já respondeu */
  awake?: boolean;
  /** espera o servidor antes de enviar */
  ready?: () => Promise<void>;
};

export function AuthPage({ mode, awake = true, ready }: Props) {
  useTitle(mode === "register" ? "Criar conta" : "Entrar");
  const client = useQueryClient();
  const pointer = usePointer();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const register = mode === "register";
  const submit = useMutation({
    mutationFn: async () => {
      await ready?.();
      return api<User>(register ? "/auth/register" : "/auth/login", {
        method: "POST",
        json: register ? form : { email: form.email, password: form.password },
      });
    },
    onSuccess: async (user) => {
      // uma consulta de sessão ainda no ar não pode desfazer a entrada
      await client.cancelQueries({ queryKey: ["me"] });
      // nada de outra conta fica em cache; "me" é atualizada, não removida, para a tela reagir
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      client.setQueryData(["me"], user);
    },
  });
  // trocar entre entrar e cadastrar não leva o erro junto; o que foi digitado fica
  const waking = submit.isPending && !awake;
  const { reset } = submit;
  useEffect(() => reset(), [mode, reset]);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    submit.mutate();
  }

  return (
    <div className="flex min-h-dvh flex-col p-3 md:grid md:grid-cols-[1.2fr_1fr] md:p-4">
      <header className="cobalt flex flex-col rounded-2xl bg-canvas px-5 pt-5 pb-8 md:gap-6 md:overflow-clip md:rounded-3xl md:px-12 md:py-10">
        <div>
          <Link to="/" className="-m-1.5 inline-block p-1.5">
            <Wordmark className="text-xl" />
          </Link>
          <Layer pointer={pointer} depth={-18}>
            <p className="rise display mt-8 max-w-xl text-[2.6rem] text-balance md:mt-10 md:text-6xl">
              Pergunte aos seus documentos e confira a página
            </p>
          </Layer>
        </div>
        <SceneSlot />
        <div className="hidden md:block">
          <Layer pointer={pointer} depth={24}>
            <FlowDiagram />
          </Layer>
        </div>
      </header>
      <main className="flex-1 px-3 py-10 md:flex md:flex-col md:items-center md:justify-center md:px-12">
        <div className="rise w-full max-w-sm">
        <form onSubmit={onSubmit} className="space-y-4">
          <h1 className="display mb-7 text-5xl">{register ? "Criar conta" : "Entrar"}</h1>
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
          <Button type="submit" className="min-h-12! w-full" disabled={submit.isPending}>
            {waking ? "Conectando ao servidor…" : register ? "Criar conta" : "Entrar"}
          </Button>
          <p role="status" className="text-sm text-muted empty:hidden">
            {waking &&
              `O servidor gratuito estava dormindo e leva cerca de 1 minuto para acordar. ${
                register ? "Sua conta é criada" : "Você entra"
              } assim que ele responder.`}
          </p>
          <p className="text-sm">
            {register ? "Já tem conta? " : "Ainda não tem conta? "}
            <Link
              to={register ? "/entrar" : "/cadastro"}
              className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
            >
              {register ? "Entrar" : "Criar conta"}
            </Link>
          </p>
          {register && <p className="text-sm text-muted">{PRIVACY_NOTICE}</p>}
        </form>
        </div>
      </main>
    </div>
  );
}
