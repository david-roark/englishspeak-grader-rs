export interface PromptSnippet {
  id: string;
  label: string;
  prompt: string;
}

export const PROMPT_SNIPPETS_STORAGE_KEY = "esg_deep_prompt_snippets_v1";

export const DEFAULT_DEEP_PROMPT_SNIPPETS: PromptSnippet[] = [
  {
    id: "parent_note",
    label: "Soạn nhận xét gửi phụ huynh",
    prompt:
      "Hãy viết một đoạn nhận xét thân thiện, tinh tế và mang tính khích lệ (khoảng 120–180 chữ) để giáo viên gửi thẳng cho phụ huynh về bài nói này, nêu rõ điểm tốt và 1–2 hướng cần đồng hành luyện thêm ở nhà.",
  },
  {
    id: "plan_7_days",
    label: "Lộ trình luyện nói 7 ngày",
    prompt:
      "Dựa trên các lỗi thực tế trong bài nói, hãy lập kế hoạch luyện nói 7 ngày (mỗi ngày 10–15 phút) với bài tập cụ thể giúp học sinh khắc phục điểm yếu nhanh nhất.",
  },
  {
    id: "pronunciation_deep",
    label: "Phân tích sâu phát âm & ngữ điệu",
    prompt:
      "Hãy nghe kỹ lại và phân tích chuyên sâu về phát âm (âm cuối, nguyên âm/phụ âm dễ nhầm), trọng âm từ, nối âm và ngữ điệu câu của học sinh, kèm ví dụ luyện đọc.",
  },
  {
    id: "grammar_drills",
    label: "Bài tập sửa lỗi ngữ pháp & từ vựng",
    prompt:
      "Tổng hợp các lỗi ngữ pháp và cách dùng từ chưa tự nhiên của học sinh, giải thích ngắn gọn và tạo 5 câu luyện tập/biến đổi câu để học sinh tự sửa.",
  },
];

export function loadPromptSnippets(): PromptSnippet[] {
  try {
    const raw = window.localStorage.getItem(PROMPT_SNIPPETS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_DEEP_PROMPT_SNIPPETS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_DEEP_PROMPT_SNIPPETS];
    const valid = parsed.filter(
      (item): item is PromptSnippet =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.label === "string" &&
        typeof item.prompt === "string" &&
        item.label.trim().length > 0 &&
        item.prompt.trim().length > 0
    );
    return valid.length > 0 ? valid : [...DEFAULT_DEEP_PROMPT_SNIPPETS];
  } catch {
    return [...DEFAULT_DEEP_PROMPT_SNIPPETS];
  }
}

export function savePromptSnippets(snippets: PromptSnippet[]): PromptSnippet[] {
  const cleaned = snippets
    .map((s) => ({
      id: s.id.trim() || `snip_${Date.now()}`,
      label: s.label.trim(),
      prompt: s.prompt.trim(),
    }))
    .filter((s) => s.label && s.prompt);

  try {
    window.localStorage.setItem(
      PROMPT_SNIPPETS_STORAGE_KEY,
      JSON.stringify(cleaned)
    );
  } catch {
    // Ignore storage quota errors
  }
  return cleaned;
}

export function resetPromptSnippets(): PromptSnippet[] {
  const defaults = [...DEFAULT_DEEP_PROMPT_SNIPPETS];
  savePromptSnippets(defaults);
  return defaults;
}
