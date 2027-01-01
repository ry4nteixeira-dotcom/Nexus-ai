import type { Document } from "../../lib/api/types";
import { STATUS } from "./status";

export function StatusBadge({ status }: { status: Document["status"] }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${STATUS[status].tone}`}
    >
      {STATUS[status].label}
    </span>
  );
}
