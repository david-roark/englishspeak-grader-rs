import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export type ToastTone = "success" | "danger" | "warning" | "info";

export interface ToastOptions {
  tone?: ToastTone;
  title?: string;
  message: string;
  durationMs?: number;
}

interface ToastItem {
  id: number;
  tone: ToastTone;
  title?: string;
  message: string;
  durationMs: number;
}

interface ToastContextValue {
  show: (opts: ToastOptions) => number;
  success: (message: string, title?: string) => number;
  error: (message: string, title?: string) => number;
  warning: (message: string, title?: string) => number;
  info: (message: string, title?: string) => number;
  dismiss: (id: number) => void;
}

const DEFAULT_DURATION_MS: Record<ToastTone, number> = {
  success: 3500,
  info: 3500,
  warning: 5000,
  danger: 6000,
};

const MAX_ACTIVE_TOASTS = 4;

const TONE_STYLES: Record<
  ToastTone,
  { border: string; iconColor: string; Icon: typeof Info }
> = {
  success: {
    border: "border-success-border border-l-4 border-l-success",
    iconColor: "text-success-text",
    Icon: CheckCircle2,
  },
  danger: {
    border: "border-danger-border border-l-4 border-l-danger",
    iconColor: "text-danger-text",
    Icon: AlertCircle,
  },
  warning: {
    border: "border-warning-border border-l-4 border-l-warning",
    iconColor: "text-warning-text",
    Icon: AlertTriangle,
  },
  info: {
    border: "border-accent-border border-l-4 border-l-accent",
    iconColor: "text-accent-text",
    Icon: Info,
  },
};

const NOOP_TOAST: ToastContextValue = {
  show: () => 0,
  success: () => 0,
  error: () => 0,
  warning: () => 0,
  info: () => 0,
  dismiss: () => {},
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const dismiss = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback(
    (opts: ToastOptions): number => {
      const tone: ToastTone = opts.tone ?? "info";
      const durationMs =
        opts.durationMs !== undefined
          ? opts.durationMs
          : DEFAULT_DURATION_MS[tone];
      const id = nextIdRef.current++;

      setToasts((prev) => {
        const next = [...prev, { id, tone, title: opts.title, message: opts.message, durationMs }];
        if (next.length > MAX_ACTIVE_TOASTS) {
          const evicted = next.slice(0, next.length - MAX_ACTIVE_TOASTS);
          for (const item of evicted) {
            const timer = timersRef.current.get(item.id);
            if (timer) {
              clearTimeout(timer);
              timersRef.current.delete(item.id);
            }
          }
          return next.slice(-MAX_ACTIVE_TOASTS);
        }
        return next;
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id);
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    []
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const success = useCallback(
    (message: string, title?: string) =>
      show({ tone: "success", message, title }),
    [show]
  );
  const error = useCallback(
    (message: string, title?: string) =>
      show({ tone: "danger", message, title }),
    [show]
  );
  const warning = useCallback(
    (message: string, title?: string) =>
      show({ tone: "warning", message, title }),
    [show]
  );
  const info = useCallback(
    (message: string, title?: string) =>
      show({ tone: "info", message, title }),
    [show]
  );

  const value = useMemo<ToastContextValue>(
    () => ({ show, success, error, warning, info, dismiss }),
    [show, success, error, warning, info, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-[var(--z-toast)] flex w-full max-w-sm flex-col gap-2"
        >
          {toasts.map((t) => {
            const { border, iconColor, Icon } = TONE_STYLES[t.tone];
            return (
              <div
                key={t.id}
                role={t.tone === "danger" ? "alert" : "status"}
                className={`esg-animate-scale pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-card px-3.5 py-3 shadow-lg ${border}`}
              >
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
                <div className="min-w-0 flex-1 text-xs leading-relaxed">
                  {t.title && (
                    <div className="font-bold text-ink">{t.title}</div>
                  )}
                  <div className="text-ink-secondary">{t.message}</div>
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Đóng thông báo"
                  className="rounded-md p-0.5 text-ink-subtle hover:bg-hover hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastContextValue {
  return useContext(ToastContext) ?? NOOP_TOAST;
}
