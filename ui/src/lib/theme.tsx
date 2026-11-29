import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type ThemeId =
  | "light"
  | "sepia"
  | "mist"
  | "dark"
  | "midnight"
  | "forest";
export type ColorScheme = "light" | "dark";

export type ThemeFontFamily =
  | "be_vietnam"
  | "lexend"
  | "noto_sans"
  | "system"
  | "serif"
  | "mono"
  | "custom";
export type ThemeFontWeight = "light" | "normal" | "medium" | "semibold";

export interface ThemePreset {
  id: ThemeId;
  label: string;
  description: string;
  colorScheme: ColorScheme;
  canvasSwatch: string;
  cardSwatch: string;
  accentSwatch: string;
}

export interface ThemePreferences {
  theme: ThemeId;
  fontFamily: ThemeFontFamily;
  customFontFamily: string;
  fontWeight: ThemeFontWeight;
  fontSize: number;
}

export interface FontSizePreset {
  size: number;
  label: string;
  description: string;
}

export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 22;
export const DEFAULT_FONT_SIZE = 16;

export const FONT_SIZE_PRESETS: FontSizePreset[] = [
  { size: 13, label: "Nhỏ", description: "Hiển thị nhiều thông tin hơn (13px)" },
  { size: 16, label: "Mặc định", description: "Cân đối chuẩn (16px)" },
  { size: 18, label: "Lớn", description: "Dễ đọc khi chấm bài lâu (18px)" },
  { size: 20, label: "Rất lớn", description: "Chữ to rõ nét (20px)" },
];

export function clampFontSize(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_FONT_SIZE;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(val)));
}

export const THEME_STORAGE_KEY = "englishspeak_grader_theme";

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "light",
    label: "Sáng chuẩn",
    description: "Nền trắng xám rõ nét",
    colorScheme: "light",
    canvasSwatch: "#f6f7fb",
    cardSwatch: "#ffffff",
    accentSwatch: "#4f46e5",
  },
  {
    id: "sepia",
    label: "Giấy ấm",
    description: "Vàng kem dịu mắt khi đọc lâu",
    colorScheme: "light",
    canvasSwatch: "#f3ece0",
    cardSwatch: "#fcf8f0",
    accentSwatch: "#b45309",
  },
  {
    id: "mist",
    label: "Xám sương",
    description: "Xám mát giảm chói nhẹ",
    colorScheme: "light",
    canvasSwatch: "#e8eef6",
    cardSwatch: "#f7f9fc",
    accentSwatch: "#0284c7",
  },
  {
    id: "dark",
    label: "Tối chuẩn",
    description: "Xanh than dịu mắt ban đêm",
    colorScheme: "dark",
    canvasSwatch: "#0b1120",
    cardSwatch: "#111a2e",
    accentSwatch: "#4f46e5",
  },
  {
    id: "midnight",
    label: "Đêm sâu",
    description: "Đen sâu độ tương phản cao",
    colorScheme: "dark",
    canvasSwatch: "#050811",
    cardSwatch: "#0c1322",
    accentSwatch: "#0284c7",
  },
  {
    id: "forest",
    label: "Rừng đêm",
    description: "Xanh rêu tối giảm ánh sáng xanh",
    colorScheme: "dark",
    canvasSwatch: "#081411",
    cardSwatch: "#0f1f1b",
    accentSwatch: "#059669",
  },
];

export interface ThemeFontOption {
  id: ThemeFontFamily;
  label: string;
  description: string;
  stack: string;
}

export interface ThemeFontWeightOption {
  id: ThemeFontWeight;
  label: string;
  numeric: number;
}

export const THEME_FONTS: ThemeFontOption[] = [
  {
    id: "be_vietnam",
    label: "Be Vietnam Pro",
    description: "Mặc định chuẩn tiếng Việt",
    stack: '"Be Vietnam Pro", "Noto Sans", system-ui, -apple-system, sans-serif',
  },
  {
    id: "lexend",
    label: "Lexend",
    description: "Dễ đọc, hỗ trợ đủ độ dày",
    stack: '"Lexend", "Noto Sans", system-ui, sans-serif',
  },
  {
    id: "noto_sans",
    label: "Noto Sans",
    description: "Trung tính, rõ nét",
    stack: '"Noto Sans", system-ui, -apple-system, sans-serif',
  },
  {
    id: "system",
    label: "Hệ thống",
    description: "Font mặc định của máy",
    stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
  {
    id: "serif",
    label: "Serif (Sách)",
    description: "Có chân, kiểu văn bản",
    stack: 'Georgia, "Times New Roman", Times, serif',
  },
  {
    id: "mono",
    label: "Monospace",
    description: "Đều nét kiểu code",
    stack: '"JetBrains Mono", "Fira Code", ui-monospace, Menlo, Consolas, monospace',
  },
  {
    id: "custom",
    label: "Tự nhập tên",
    description: "Font đã cài trên máy",
    stack: 'system-ui, sans-serif',
  },
];

export const THEME_FONT_WEIGHTS: ThemeFontWeightOption[] = [
  { id: "light", label: "Mảnh", numeric: 300 },
  { id: "normal", label: "Chuẩn", numeric: 400 },
  { id: "medium", label: "Hơi đậm", numeric: 500 },
  { id: "semibold", label: "Đậm rõ", numeric: 600 },
];

export const DEFAULT_THEME: ThemePreferences = {
  theme: "light",
  fontFamily: "be_vietnam",
  customFontFamily: "",
  fontWeight: "normal",
  fontSize: DEFAULT_FONT_SIZE,
};

const VALID_THEMES = new Set<ThemeId>([
  "light",
  "sepia",
  "mist",
  "dark",
  "midnight",
  "forest",
]);
const VALID_FONTS = new Set<ThemeFontFamily>([
  "be_vietnam",
  "lexend",
  "noto_sans",
  "system",
  "serif",
  "mono",
  "custom",
]);
const VALID_WEIGHTS = new Set<ThemeFontWeight>([
  "light",
  "normal",
  "medium",
  "semibold",
]);

interface LegacyThemeShape {
  theme?: unknown;
  surface?: unknown;
  mode?: unknown;
  fontFamily?: unknown;
  customFontFamily?: unknown;
  fontWeight?: unknown;
  fontSize?: unknown;
}

const LEGACY_SURFACE_THEMES = new Set<ThemeId>([
  "light",
  "sepia",
  "mist",
  "dark",
  "midnight",
]);

export function getThemePreset(id: ThemeId): ThemePreset {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function loadThemePreferences(): ThemePreferences {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as LegacyThemeShape;

    let theme: ThemeId = DEFAULT_THEME.theme;
    if (typeof parsed.theme === "string" && VALID_THEMES.has(parsed.theme as ThemeId)) {
      theme = parsed.theme as ThemeId;
    } else if (
      typeof parsed.surface === "string" &&
      LEGACY_SURFACE_THEMES.has(parsed.surface as ThemeId)
    ) {
      theme = parsed.surface as ThemeId;
    } else if (parsed.mode === "dark") {
      theme = "dark";
    }

    const fontFamily =
      typeof parsed.fontFamily === "string" &&
      VALID_FONTS.has(parsed.fontFamily as ThemeFontFamily)
        ? (parsed.fontFamily as ThemeFontFamily)
        : DEFAULT_THEME.fontFamily;
    const customFontFamily =
      typeof parsed.customFontFamily === "string"
        ? parsed.customFontFamily
        : "";
    const fontWeight =
      typeof parsed.fontWeight === "string" &&
      VALID_WEIGHTS.has(parsed.fontWeight as ThemeFontWeight)
        ? (parsed.fontWeight as ThemeFontWeight)
        : DEFAULT_THEME.fontWeight;
    const fontSize =
      typeof parsed.fontSize === "number"
        ? clampFontSize(parsed.fontSize)
        : DEFAULT_FONT_SIZE;

    return {
      theme,
      fontFamily,
      customFontFamily,
      fontWeight,
      fontSize,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function applyThemeToDocument(prefs: ThemePreferences): ColorScheme {
  const preset = getThemePreset(prefs.theme);
  const root = document.documentElement;
  const fontSize = clampFontSize(prefs.fontSize);

  root.dataset.theme = preset.id;
  root.dataset.colorScheme = preset.colorScheme;
  root.dataset.fontSize = String(fontSize);
  root.dataset.fontWeight = prefs.fontWeight;

  delete root.dataset.themeMode;
  delete root.dataset.surface;
  delete root.dataset.accent;

  root.style.colorScheme = preset.colorScheme;
  root.style.fontSize = `${fontSize}px`;

  const fontPreset = THEME_FONTS.find((f) => f.id === prefs.fontFamily);
  const resolvedFontStack =
    prefs.fontFamily === "custom" && prefs.customFontFamily.trim()
      ? `${prefs.customFontFamily.trim()}, "Be Vietnam Pro", system-ui, sans-serif`
      : fontPreset?.stack ?? THEME_FONTS[0].stack;
  root.style.setProperty("--app-font-family", resolvedFontStack);

  const weightPreset = THEME_FONT_WEIGHTS.find((w) => w.id === prefs.fontWeight);
  root.style.setProperty(
    "--app-font-weight",
    String(weightPreset?.numeric ?? 400)
  );

  return preset.colorScheme;
}

interface ThemeContextValue {
  theme: ThemeId;
  colorScheme: ColorScheme;
  fontFamily: ThemeFontFamily;
  customFontFamily: string;
  fontWeight: ThemeFontWeight;
  fontSize: number;
  setTheme: (theme: ThemeId) => void;
  setFontFamily: (fontFamily: ThemeFontFamily) => void;
  setCustomFontFamily: (name: string) => void;
  setFontWeight: (weight: ThemeFontWeight) => void;
  setFontSize: (size: number) => void;
  stepFontSize: (delta: number) => void;
  resetTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<ThemePreferences>(() =>
    loadThemePreferences()
  );

  useEffect(() => {
    saveThemePreferences(prefs);
    applyThemeToDocument(prefs);
  }, [prefs]);

  const setTheme = useCallback((theme: ThemeId) => {
    setPrefs((prev) => ({ ...prev, theme }));
  }, []);

  const setFontFamily = useCallback((fontFamily: ThemeFontFamily) => {
    setPrefs((prev) => ({ ...prev, fontFamily }));
  }, []);

  const setCustomFontFamily = useCallback((customFontFamily: string) => {
    setPrefs((prev) => ({ ...prev, fontFamily: "custom", customFontFamily }));
  }, []);

  const setFontWeight = useCallback((fontWeight: ThemeFontWeight) => {
    setPrefs((prev) => ({ ...prev, fontWeight }));
  }, []);

  const setFontSize = useCallback((size: number) => {
    setPrefs((prev) => ({ ...prev, fontSize: clampFontSize(size) }));
  }, []);

  const stepFontSize = useCallback((delta: number) => {
    setPrefs((prev) => ({
      ...prev,
      fontSize: clampFontSize(prev.fontSize + delta),
    }));
  }, []);

  const resetTheme = useCallback(() => {
    setPrefs(DEFAULT_THEME);
  }, []);

  const colorScheme = useMemo(
    () => getThemePreset(prefs.theme).colorScheme,
    [prefs.theme]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: prefs.theme,
      colorScheme,
      fontFamily: prefs.fontFamily,
      customFontFamily: prefs.customFontFamily,
      fontWeight: prefs.fontWeight,
      fontSize: prefs.fontSize,
      setTheme,
      setFontFamily,
      setCustomFontFamily,
      setFontWeight,
      setFontSize,
      stepFontSize,
      resetTheme,
    }),
    [
      prefs.theme,
      colorScheme,
      prefs.fontFamily,
      prefs.customFontFamily,
      prefs.fontWeight,
      prefs.fontSize,
      setTheme,
      setFontFamily,
      setCustomFontFamily,
      setFontWeight,
      setFontSize,
      stepFontSize,
      resetTheme,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
