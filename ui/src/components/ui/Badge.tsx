import type { HTMLAttributes, ReactNode } from "react";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-line/80 bg-muted text-ink-secondary",
  accent: "border-accent-border/80 bg-accent-soft text-accent-text",
  success: "border-success-border/80 bg-success-soft text-success-text",
  warning: "border-warning-border/80 bg-warning-soft text-warning-strong",
  danger: "border-danger-border/80 bg-danger-soft text-danger-text",
  info: "border-info-border/80 bg-info-soft text-info-text",
};

export function Badge({
  tone = "neutral",
  className = "",
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight ${TONE_CLASSES[tone]} ${className}`}
      {...rest}
    >
      {children}
    </span>
  );
}
