import { setLook, useLook } from "../lib/look";

export function LookSwitch() {
  const look = useLook();
  return (
    <div
      role="group"
      aria-label="Versão do visual"
      className="fixed right-3 bottom-3 z-10 flex items-center gap-1 rounded-lg border border-line bg-surface p-1 text-sm shadow-lg"
    >
      <span className="px-2 text-muted">Visual</span>
      {(["a", "b"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={look === option}
          onClick={() => setLook(option)}
          className="min-h-9 min-w-9 rounded-md font-semibold uppercase aria-pressed:bg-action aria-pressed:text-action-ink"
        >
          {option}
        </button>
      ))}
    </div>
  );
}
