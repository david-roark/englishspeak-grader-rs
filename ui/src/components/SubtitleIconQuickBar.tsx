const SUBTITLE_QUICK_ICONS = ["🎓", "💡", "🎤", "✅", "⚠️", "⭐", "💬"] as const;

interface SubtitleIconQuickBarProps {
  label: string;
  value: string;
  onChange: (next: string) => void;
}

export function SubtitleIconQuickBar({
  label,
  value,
  onChange,
}: SubtitleIconQuickBarProps) {
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <span className="text-[10px] text-ink-subtle">{label}:</span>
      {SUBTITLE_QUICK_ICONS.map((icon) => (
        <button
          key={icon}
          type="button"
          onClick={() =>
            onChange(value.trim() ? `${value.trimEnd()} ${icon}` : `${icon} `)
          }
          title={`Chèn ${icon}`}
          style={{ fontFamily: `"Noto Emoji", sans-serif` }}
          className="rounded border border-line bg-subtle px-1.5 py-0.5 text-xs leading-none hover:border-accent-border-strong hover:bg-accent-soft"
        >
          {icon}
        </button>
      ))}
    </div>
  );
}
