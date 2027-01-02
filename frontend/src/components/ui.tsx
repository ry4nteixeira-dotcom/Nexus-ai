import { Fragment, useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { ApiError, errorText } from "../lib/api/client";

const styles = {
  primary: "bg-action text-action-ink hover:bg-action-hover disabled:bg-line disabled:text-muted",
  quiet: "bg-surface shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1.5px_var(--accent)] disabled:opacity-45",
  destroy: "bg-bad text-white hover:bg-bad/90",
  danger: "bg-surface text-bad shadow-[inset_0_0_0_1px_var(--line)] hover:shadow-[inset_0_0_0_1.5px_var(--bad)] disabled:opacity-45",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-[background-color,box-shadow,scale] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100 ${styles[variant]}`;
export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof styles }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export function Field({
  label,
  hint,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`mt-2 min-h-12 w-full rounded-lg border border-control bg-surface px-4 transition-[border-color,box-shadow] duration-150 outline-none! hover:border-ink focus:border-accent focus:ring-3 focus:ring-accent/20 read-only:border-transparent read-only:bg-sunken read-only:text-muted`}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-lg bg-bad-tint px-4 py-3 text-sm text-bad">
      {children}
    </p>
  ) : null;
}

/** O que não carregou, com a saída. Quando insistir não adianta (não existe), só o motivo. */
export function Problem({ error, onRetry, busy }: { error: unknown; onRetry: () => void; busy: boolean }) {
  const final = error instanceof ApiError && error.status === 404;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl bg-bad-tint p-5 text-left">
      <p role="alert" className="min-w-0 flex-1 basis-56 text-sm text-bad">
        {errorText(error)}
      </p>
      {!final && (
        <Button variant="quiet" className="shrink-0" disabled={busy} onClick={onRetry}>
          {busy ? "Tentando…" : "Tentar novamente"}
        </Button>
      )}
    </div>
  );
}

/** Nome de arquivo que prefere quebrar depois de "_" ou "-" a partir uma palavra ao meio. */
export const FileName = ({ children }: { children: string }) =>
  children.split(/(?<=[_-])(?=[^_-])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));

/** Botão que só age depois de confirmar em uma janela. O foco começa em Cancelar. */
export function ConfirmButton({
  title,
  about,
  action,
  onConfirm,
  ...button
}: { title: ReactNode; about: string; action: string; onConfirm: () => void } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "title" | "onClick"
>) {
  const id = useId();
  const box = useRef<HTMLDialogElement>(null);
  const close = () => box.current?.close();
  return (
    <>
      <Button variant="danger" {...button} onClick={() => box.current?.showModal()} />
      <dialog
        ref={box}
        aria-labelledby={id}
        aria-describedby={`${id}-about`}
        // o fundo escurecido também faz parte do dialog: tocar nele fecha
        onClick={(event) => event.target === box.current && close()}
        className="ask m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-surface text-left text-ink shadow-float"
      >
        <div className="p-7">
          <h2 id={id} className="display text-3xl wrap-anywhere">
            {title}
          </h2>
          <p id={`${id}-about`} className="mt-2 text-sm text-muted">
            {about}
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="quiet" onClick={close}>
              Cancelar
            </Button>
            <Button
              variant="destroy"
              onClick={() => {
                close();
                onConfirm();
              }}
            >
              {action}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/** Linhas de texto desenhadas: a folha, sem o conteúdo. */
export const Lines = ({ widths }: { widths: string[] }) => (
  <div aria-hidden className="space-y-2">
    {widths.map((width, index) => (
      <div key={index} className="h-1 rounded-full bg-line" style={{ width }} />
    ))}
  </div>
);

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="display text-4xl md:text-5xl">{children}</h1>;
}

/** Cartão com título. */
export function Panel({
  title,
  className = "",
  children,
}: {
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={`card min-w-0 rounded-2xl p-6 md:p-8 ${className}`}
    >
      {title && (
        <h2 id={id} className="display mb-5 text-2xl">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

/** Botão que abre um cartão flutuante; fecha com Esc, ao tocar fora ou ao seguir um link. */
export function Disclosure({
  label,
  className = "",
  panelClass = "",
  children,
}: {
  label: ReactNode;
  className?: string;
  panelClass?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) box.current.open = false;
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);
  return (
    <details
      ref={box}
      className="group relative min-w-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !box.current?.open) return;
        box.current.open = false;
        box.current.querySelector("summary")?.focus();
      }}
    >
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm transition-[color,border-color,scale] duration-150 active:scale-[0.97] [&::-webkit-details-marker]:hidden ${className}`}
      >
        {label}
      </summary>
      <div
        onClick={(event) => {
          if (box.current && (event.target as Element).closest("a")) box.current.open = false;
        }}
        className={`pop absolute z-20 w-80 max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-xl bg-surface p-1.5 shadow-float ${panelClass}`}
      >
        {children}
      </div>
    </details>
  );
}

/** Pedaço do contorno da tela enquanto o conteúdo não chega. */
export const Block = ({ className }: { className: string }) => (
  <div className={`rounded-lg bg-line motion-safe:animate-pulse ${className}`} />
);

/** O contorno do que vem, no tamanho em que vem: nada pula quando chega. */
export const Loading = ({ children }: { children?: ReactNode }) => (
  <div role="status">
    <span className="sr-only">Carregando…</span>
    {/* respostas rápidas chegam antes do contorno, que assim não pisca */}
    <div aria-hidden className="light-up [animation-delay:350ms]">
      {children ?? "Carregando…"}
    </div>
  </div>
);

/** Duas folhas em pé ligadas por uma dobra: o N do Nexus. O mesmo desenho está em public/favicon.svg. */
export function Wordmark({ className = "text-2xl" }: { className?: string }) {
  const fold = useId();
  return (
    <p className={`display flex items-center gap-2.5 whitespace-nowrap ${className}`}>
      <svg viewBox="0 0 32 32" aria-hidden className="size-[1.7em] shrink-0">
        <linearGradient id={fold} x1="13.4" y1="8" x2="18.6" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7f92ff" />
          <stop offset="1" stopColor="#c9d3ff" />
        </linearGradient>
        <rect width="32" height="32" rx="8.5" fill="var(--logo, var(--cobalt))" />
        <path d="M13.3 7 18.7 16v9L13.3 16z" fill={`url(#${fold})`} />
        <path
          d="M9 7h4.4v17a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM19.6 7H23a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1h-4.4V8a1 1 0 0 1 1-1z"
          fill="#fff"
        />
      </svg>
      Nexus AI
    </p>
  );
}

export const PRIVACY_NOTICE =
  "Demonstração. Não envie documentos confidenciais ou com dados pessoais.";
