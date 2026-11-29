import { useEffect, useRef, useState } from "react";
import {
  Check,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Type,
} from "lucide-react";
import {
  DEFAULT_FONT_SIZE,
  FONT_SIZE_PRESETS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  THEME_PRESETS,
  getThemePreset,
  useTheme,
} from "../lib/theme";

export function ThemeSwitcher() {
  const { theme, fontSize, setTheme, setFontSize, stepFontSize } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const currentTheme = getThemePreset(theme);

  return (
    <div ref={containerRef} className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Chọn bộ chủ đề và cỡ chữ"
        title={`Chủ đề: ${currentTheme.label} · Cỡ chữ: ${fontSize}px`}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
          open
            ? "border-accent-border-strong bg-accent-soft text-accent-text"
            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:bg-hover"
        }`}
      >
        <span
          className="relative flex h-3.5 w-3.5 items-center justify-center rounded-full border border-black/15"
          style={{ backgroundColor: currentTheme.canvasSwatch }}
        >
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: currentTheme.accentSwatch }}
          />
        </span>
        <Palette className="h-3.5 w-3.5 text-ink-muted" />
        <span className="hidden text-xs font-medium text-ink-secondary sm:inline">
          {currentTheme.label}
        </span>
        <span className="hidden font-mono text-[11px] tabular-nums text-ink-muted sm:inline">
          · {fontSize}px
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Tùy chỉnh chủ đề và cỡ chữ"
          className="esg-animate-scale absolute right-0 top-full z-50 mt-2 w-80 rounded-2xl border border-line bg-card p-4 shadow-xl"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-bold text-ink">
              Bộ chủ đề (Theme)
            </span>
            <span className="text-[11px] font-medium text-ink-muted">
              {currentTheme.label}
            </span>
          </div>
          <div className="grid max-h-60 grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
            {THEME_PRESETS.map((item) => {
              const selected = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  title={item.description}
                  className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                    selected
                      ? "border-accent-border-strong bg-accent-soft font-semibold text-accent-strong"
                      : "border-line text-ink-secondary hover:border-line-strong hover:bg-hover"
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <span
                      className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded-md border border-black/15"
                      style={{ backgroundColor: item.canvasSwatch }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: item.accentSwatch }}
                      />
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-accent-text" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-3 border-t border-line-subtle pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                <Type className="h-3.5 w-3.5 text-accent-text" />
                Cỡ chữ hiển thị
              </span>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-accent-text">
                  {fontSize}px
                </span>
                {fontSize !== DEFAULT_FONT_SIZE && (
                  <button
                    type="button"
                    onClick={() => setFontSize(DEFAULT_FONT_SIZE)}
                    className="rounded-md p-1 text-ink-subtle hover:bg-hover hover:text-ink-secondary"
                    title="Đặt lại 16px mặc định"
                    aria-label="Đặt lại cỡ chữ mặc định"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={fontSize <= MIN_FONT_SIZE}
                onClick={() => stepFontSize(-1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-secondary hover:bg-hover disabled:opacity-40"
                title="Giảm cỡ chữ"
                aria-label="Giảm cỡ chữ"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <div className="grid flex-1 grid-cols-4 gap-1">
                {FONT_SIZE_PRESETS.map((p) => {
                  const active = fontSize === p.size;
                  return (
                    <button
                      key={p.size}
                      type="button"
                      onClick={() => setFontSize(p.size)}
                      title={p.description}
                      className={`h-7 rounded-lg border text-[11px] font-semibold transition-colors ${
                        active
                          ? "border-accent-border-strong bg-accent-soft text-accent-text"
                          : "border-line text-ink-secondary hover:bg-hover"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={fontSize >= MAX_FONT_SIZE}
                onClick={() => stepFontSize(1)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-line text-ink-secondary hover:bg-hover disabled:opacity-40"
                title="Tăng cỡ chữ"
                aria-label="Tăng cỡ chữ"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
