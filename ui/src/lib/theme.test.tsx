import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import {
  applyThemeToDocument,
  DEFAULT_THEME,
  loadThemePreferences,
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from "./theme";

function ThemeProbe() {
  const {
    theme,
    colorScheme,
    fontFamily,
    fontWeight,
    fontSize,
    setTheme,
    setFontFamily,
    setFontWeight,
    setFontSize,
    resetTheme,
  } = useTheme();

  return (
    <div>
      <span data-testid="state">
        {`${theme}|${colorScheme}|${fontFamily}|${fontWeight}|${fontSize}`}
      </span>
      <button type="button" onClick={() => setTheme("sepia")}>
        Sepia
      </button>
      <button type="button" onClick={() => setTheme("midnight")}>
        Midnight
      </button>
      <button type="button" onClick={() => setTheme("sage")}>
        Sage
      </button>
      <button type="button" onClick={() => setTheme("forest")}>
        Forest
      </button>
      <button type="button" onClick={() => setTheme("warm_dark")}>
        WarmDark
      </button>
      <button type="button" onClick={() => setTheme("arctic")}>
        Arctic
      </button>
      <button type="button" onClick={() => setTheme("plum")}>
        Plum
      </button>
      <button type="button" onClick={() => setTheme("nord")}>
        Nord
      </button>
      <button type="button" onClick={() => setTheme("graphite")}>
        Graphite
      </button>
      <button type="button" onClick={() => setFontFamily("lexend")}>
        Lexend
      </button>
      <button type="button" onClick={() => setFontWeight("semibold")}>
        Semibold
      </button>
      <button type="button" onClick={() => setFontSize(18)}>
        Font18
      </button>
      <button type="button" onClick={resetTheme}>
        Reset
      </button>
    </div>
  );
}

describe("theme preferences & provider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("style");
    applyThemeToDocument(DEFAULT_THEME);
  });

  it("falls back safely when localStorage contains invalid JSON", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "{bad json");
    expect(loadThemePreferences()).toEqual(DEFAULT_THEME);
  });

  it("migrates legacy mode and surface preferences cleanly", () => {
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "dark", surface: "auto", fontSize: 18 })
    );
    expect(loadThemePreferences()).toEqual({
      ...DEFAULT_THEME,
      theme: "dark",
      fontSize: 18,
    });

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "system", surface: "sepia" })
    );
    expect(loadThemePreferences().theme).toBe("sepia");
  });

  it("applies fixed theme presets, font, weight, and fontSize to documentElement", () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByText("Sepia"));
    expect(document.documentElement.dataset.theme).toBe("sepia");
    expect(document.documentElement.dataset.colorScheme).toBe("light");

    fireEvent.click(screen.getByText("Midnight"));
    expect(document.documentElement.dataset.theme).toBe("midnight");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("Sage"));
    expect(document.documentElement.dataset.theme).toBe("sage");
    expect(document.documentElement.dataset.colorScheme).toBe("light");

    fireEvent.click(screen.getByText("Forest"));
    expect(document.documentElement.dataset.theme).toBe("forest");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("WarmDark"));
    expect(document.documentElement.dataset.theme).toBe("warm_dark");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("Arctic"));
    expect(document.documentElement.dataset.theme).toBe("arctic");
    expect(document.documentElement.dataset.colorScheme).toBe("light");

    fireEvent.click(screen.getByText("Plum"));
    expect(document.documentElement.dataset.theme).toBe("plum");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("Nord"));
    expect(document.documentElement.dataset.theme).toBe("nord");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("Graphite"));
    expect(document.documentElement.dataset.theme).toBe("graphite");
    expect(document.documentElement.dataset.colorScheme).toBe("dark");

    fireEvent.click(screen.getByText("Lexend"));
    expect(
      document.documentElement.style.getPropertyValue("--app-font-family")
    ).toContain("Lexend");

    fireEvent.click(screen.getByText("Semibold"));
    expect(document.documentElement.dataset.fontWeight).toBe("semibold");
    expect(
      document.documentElement.style.getPropertyValue("--app-font-weight")
    ).toBe("600");

    fireEvent.click(screen.getByText("Font18"));
    expect(document.documentElement.dataset.fontSize).toBe("18");
    expect(document.documentElement.style.fontSize).toBe("18px");

    fireEvent.click(screen.getByText("Reset"));
    expect(screen.getByTestId("state").textContent).toBe(
      "light|light|be_vietnam|normal|16"
    );
  });
});
