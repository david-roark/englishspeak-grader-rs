import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DEEP_PROMPT_SNIPPETS,
  loadPromptSnippets,
  PROMPT_SNIPPETS_STORAGE_KEY,
  resetPromptSnippets,
  savePromptSnippets,
} from "./promptSnippets";

describe("promptSnippets", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loads default snippets when storage is empty or corrupt", () => {
    expect(loadPromptSnippets()).toEqual(DEFAULT_DEEP_PROMPT_SNIPPETS);
    window.localStorage.setItem(PROMPT_SNIPPETS_STORAGE_KEY, "{bad-json");
    expect(loadPromptSnippets()).toEqual(DEFAULT_DEEP_PROMPT_SNIPPETS);
  });

  it("saves, updates, and resets custom snippets", () => {
    const custom = [
      ...DEFAULT_DEEP_PROMPT_SNIPPETS,
      {
        id: "ielts_part2",
        label: "Mở rộng ý Part 2",
        prompt: "Gợi ý 3 ý triển khai thêm để kéo dài bài nói lên 2 phút.",
      },
    ];
    savePromptSnippets(custom);
    const loaded = loadPromptSnippets();
    expect(loaded).toHaveLength(DEFAULT_DEEP_PROMPT_SNIPPETS.length + 1);
    expect(loaded[loaded.length - 1].label).toBe("Mở rộng ý Part 2");

    const reset = resetPromptSnippets();
    expect(reset).toEqual(DEFAULT_DEEP_PROMPT_SNIPPETS);
    expect(loadPromptSnippets()).toEqual(DEFAULT_DEEP_PROMPT_SNIPPETS);
  });
});
