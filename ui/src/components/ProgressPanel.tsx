import { Loader2, XCircle } from "lucide-react";
import { Button } from "./ui";

interface ProgressPanelProps {
  stage: string;
  percent: number | null;
  onCancel?: () => void;
}

export function ProgressPanel({ stage, percent, onCancel }: ProgressPanelProps) {
  const pct =
    percent !== null ? Math.max(0, Math.min(100, Math.round(percent))) : null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="esg-animate-fade rounded-xl border border-accent-border/90 bg-accent-soft/75 p-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 text-sm font-semibold text-accent-strong">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent-text" />
          <span className="truncate">{stage}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          {pct !== null && (
            <span className="rounded-full bg-card px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-accent-text shadow-2xs">
              {pct}%
            </span>
          )}
          {onCancel && (
            <Button
              variant="secondary"
              size="xs"
              onClick={onCancel}
              leftIcon={<XCircle className="h-3.5 w-3.5 text-danger-text" />}
              className="border-danger-border text-danger-text hover:bg-danger-soft hover:text-danger-strong"
            >
              Hủy
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-accent-soft-hover/90">
        {pct !== null ? (
          <div
            className="h-full rounded-full bg-accent transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        ) : (
          <div className="esg-progress-indeterminate h-full rounded-full bg-accent" />
        )}
      </div>
    </div>
  );
}
