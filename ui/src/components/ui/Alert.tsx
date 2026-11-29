import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type AlertTone = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<
  AlertTone,
  { container: string; iconColor: string; Icon: typeof Info }
> = {
  info: {
    container: "border-accent-border/80 bg-accent-soft/70 text-accent-strong",
    iconColor: "text-accent-text",
    Icon: Info,
  },
  success: {
    container: "border-success-border/80 bg-success-soft/70 text-success-strong",
    iconColor: "text-success-text",
    Icon: CheckCircle2,
  },
  warning: {
    container: "border-warning-border/80 bg-warning-soft/75 text-warning-strong",
    iconColor: "text-warning-text",
    Icon: AlertTriangle,
  },
  danger: {
    container: "border-danger-border/80 bg-danger-soft/80 text-danger-strong",
    iconColor: "text-danger-text",
    Icon: AlertCircle,
  },
};

export function Alert({
  tone = "info",
  title,
  children,
  className = "",
}: AlertProps) {
  const { container, iconColor, Icon } = ALERT_STYLES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${container} ${className}`}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}
