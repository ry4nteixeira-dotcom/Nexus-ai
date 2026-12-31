import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet";

const styles = {
  primary: "bg-violet text-surface shadow-sm shadow-violet/30 hover:bg-violet-deep",
  quiet: "border border-line bg-surface hover:border-violet hover:text-violet",
  danger: "border border-red-800/30 bg-surface text-red-800 hover:bg-red-50",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${styles[variant]} ${focus}`;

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
        className={`mt-1.5 min-h-11 w-full rounded-lg border border-line bg-surface px-3 read-only:bg-canvas read-only:text-muted ${focus}`}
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
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">
      {children}
    </p>
  ) : null;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-2xl leading-tight font-bold tracking-tight md:text-3xl">{children}</h1>;
}

/** Superfície branca com título opcional. */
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
      className={`min-w-0 rounded-2xl border border-line bg-surface p-5 ${className}`}
    >
      {title && (
        <h2 id={id} className="mb-4 font-semibold">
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

/** Três nós ligados: "Knowledge, connected". */
export function Logo({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" aria-hidden className={className}>
      <rect width="36" height="36" rx="10" fill="#5b3fd6" />
      <path d="M11 24 18 11l7 13Z" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.6" />
      <circle cx="18" cy="11" r="3.4" fill="#fff" />
      <circle cx="11" cy="24" r="3.4" fill="#fff" />
      <circle cx="25" cy="24" r="3.4" fill="#cfc6ff" />
    </svg>
  );
}

export const PRIVACY_NOTICE =
  "Demonstração. Não envie documentos confidenciais ou com dados pessoais.";
