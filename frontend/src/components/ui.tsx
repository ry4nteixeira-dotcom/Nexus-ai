import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet";

const styles = {
  primary: "bg-violet text-surface hover:bg-[#4c38ae]",
  quiet: "border border-graphite/25 hover:border-violet hover:text-violet",
  danger: "border border-red-800/40 text-red-800 hover:bg-red-50",
};

export const buttonClass = (variant: keyof typeof styles = "primary") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-50 ${styles[variant]} ${focus}`;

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
        className={`mt-1 min-h-11 w-full rounded-md border border-graphite/25 bg-surface px-3 read-only:bg-canvas ${focus}`}
        {...props}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-graphite/75">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
      {children}
    </p>
  ) : null;
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="font-display text-3xl leading-tight md:text-4xl">{children}</h1>;
}

export const Loading = () => (
  <p role="status" className="text-graphite/75">
    Carregando…
  </p>
);

export const PRIVACY_NOTICE =
  "Demonstração. Não envie documentos confidenciais ou com dados pessoais.";
