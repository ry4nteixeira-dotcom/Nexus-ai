import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const styles = {
  primary: "bg-action text-action-ink hover:bg-action-hover",
  quiet: "border border-line hover:border-ink",
  danger: "border border-line text-bad hover:border-bad",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 text-sm font-semibold transition-[background-color,border-color,transform] duration-150 ease-out active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100 a:rounded-sm b:rounded-lg ${styles[variant]}`;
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
        className={`mt-1.5 min-h-11 w-full border border-line bg-surface px-3 transition-[border-color] hover:border-muted read-only:bg-sunken read-only:text-muted a:rounded-sm b:rounded-lg`}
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
    <p role="alert" className="border border-bad px-3 py-2 text-sm text-bad a:rounded-sm b:rounded-lg">
      {children}
    </p>
  ) : null;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-3xl leading-tight font-semibold tracking-tight a:md:text-5xl">{children}</h1>;
}

/** Seção com título. Na versão A é separada por um fio; na B é um bloco de fundo. */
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
      className={`min-w-0 a:border-t a:border-ink a:pt-4 b:rounded-xl b:bg-surface b:p-5 ${className}`}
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

/** O nome com o trecho marcado: a marca é o próprio gesto de conferir a fonte. */
export function Wordmark({ className = "text-xl" }: { className?: string }) {
  return (
    <p className={`font-semibold tracking-tight whitespace-nowrap ${className}`}>
      Nexus <span className="bg-mark px-1 text-mark-ink">AI</span>
    </p>
  );
}

export const PRIVACY_NOTICE =
  "Demonstração. Não envie documentos confidenciais ou com dados pessoais.";
