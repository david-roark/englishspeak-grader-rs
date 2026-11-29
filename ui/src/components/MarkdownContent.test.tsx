import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MarkdownContent } from "./MarkdownContent";

describe("MarkdownContent", () => {
  it("renders headings, lists, tables, blockquotes, and inline styles safely", () => {
    const md = [
      "## Lộ trình 7 ngày",
      "",
      "Học sinh cần luyện **âm cuối** và *ngữ điệu* với `shadowing`.",
      "",
      "- Ngày 1: Luyện câu ngắn",
      "- Ngày 2: Đọc chậm 5 phút",
      "",
      "1. Nghe mẫu",
      "2. Ghi âm lại",
      "",
      "> Ghi chú: Giữ nhịp đều.",
      "",
      "| Ngày | Bài tập |",
      "| --- | --- |",
      "| 1 | Shadowing |",
    ].join("\n");

    render(<MarkdownContent content={md} />);

    expect(screen.getByText("Lộ trình 7 ngày")).toBeInTheDocument();
    expect(screen.getByText("âm cuối").tagName).toBe("STRONG");
    expect(screen.getByText("ngữ điệu").tagName).toBe("EM");
    expect(screen.getByText("shadowing").tagName).toBe("CODE");
    expect(screen.getByText("Ngày 1: Luyện câu ngắn")).toBeInTheDocument();
    expect(screen.getByText("Nghe mẫu")).toBeInTheDocument();
    expect(screen.getByText("Ghi chú: Giữ nhịp đều.")).toBeInTheDocument();
    expect(screen.getByText("Shadowing")).toBeInTheDocument();
  });
});
