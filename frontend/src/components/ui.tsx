import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const styles = {
  primary: "bg-action text-action-ink shadow-[0_8px_20px_-10px_var(--action)] hover:bg-action-hover",
  quiet: "border border-line bg-surface hover:border-accent",
  danger: "border border-line bg-surface text-bad hover:border-bad",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 text-sm font-semibold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 rounded-lg ${styles[variant]}`;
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

export const Loading = () => (
  <p role="status" className="text-muted">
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
