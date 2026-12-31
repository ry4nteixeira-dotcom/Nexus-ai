import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const styles = {
  primary: "bg-action text-action-ink shadow-[0_8px_20px_-10px_var(--action)] hover:bg-action-hover disabled:bg-line disabled:text-muted disabled:shadow-none",
  quiet: "border border-line bg-surface hover:border-accent disabled:opacity-45",
  danger: "border border-line bg-surface text-bad hover:border-bad disabled:opacity-45",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 text-sm font-semibold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] disabled:active:scale-100 rounded-lg ${styles[variant]}`;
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
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={`mt-1.5 min-h-11 w-full border border-line bg-surface px-3 transition-[border-color] hover:border-muted read-only:bg-sunken read-only:text-muted rounded-lg`}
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
    <p role="alert" className="rounded-lg bg-bad-tint px-4 py-3 text-sm font-medium text-bad">
      {children}
    </p>
  ) : null;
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
  return <h1 className="text-2xl leading-tight font-bold tracking-tight md:text-3xl">{children}</h1>;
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
      className={`min-w-0 rounded-2xl border border-line bg-surface p-5 shadow-lift md:p-6 ${className}`}
    >
      {title && (
        <h2 id={id} className="mb-4 font-bold">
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
        className={`pop absolute z-20 w-80 max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-2 shadow-float ${panelClass}`}
      >
        {children}
      </div>
    </details>
  );
}

export const Loading = () => (
  // respostas rápidas chegam antes do aviso, que assim não pisca
  <p role="status" className="light-up text-muted [animation-delay:350ms]">
    Carregando…
  </p>
);

/** Uma folha com uma linha marcada: o produto em um desenho. */
export function Wordmark({ className = "text-lg" }: { className?: string }) {
  return (
    <p className={`flex items-center gap-2.5 font-bold tracking-tight whitespace-nowrap ${className}`}>
      <svg viewBox="0 0 32 32" aria-hidden className="size-[1.7em] shrink-0">
        <rect width="32" height="32" rx="9" fill="#5b45ec" />
        <path d="M9 7h9l5 5v13H9z" fill="#fff" />
        <path d="M12 14h6M12 21.5h8" stroke="#a9a1ee" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M11.5 17.8h9" stroke="#ffd92e" strokeWidth="3" />
      </svg>
      Nexus AI
    </p>
  );
}

export const PRIVACY_NOTICE =
  "Demonstração. Não envie documentos confidenciais ou com dados pessoais.";
