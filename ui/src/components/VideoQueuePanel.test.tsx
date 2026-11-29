import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { VideoQueueItem } from "../lib/queueHelpers";
import { VideoQueuePanel } from "./VideoQueuePanel";

function makeItem(
  id: string,
  name: string,
  status: VideoQueueItem["status"],
  studentNames = ""
): VideoQueueItem {
  return {
    id,
    file: {
      path: `/tmp/${name}`,
      name,
      size_bytes: 1024 * 1024,
      size_mb: 1,
    },
    studentNames,
    status,
    attempts: status === "done" ? 1 : 0,
    error: status === "error" ? "HTTP 429 Too Many Requests" : undefined,
    detail:
      status === "done"
        ? {
            id: 10,
            created_at: "2026-11-29T10:00:00Z",
            video_name: name,
            video_path: `/tmp/${name}`,
            video_size_bytes: 1024 * 1024,
            rubric_id: "ielts",
            rubric_name: "IELTS",
            task_type: "presentation",
            model: "gemini-flash-lite-latest",
            feedback_lang: "vi",
            media_resolution: "low",
            detected_language: "English",
            task_summary: "Summary",
            general_notes: "",
            duration_ms: 1000,
            students: [
              {
                id: 1,
                original_ai_name: "An",
                assessment: {
                  student_name: "An",
                  name_confident: true,
                  criteria: [],
                  total_score: 8.5,
                  max_total_score: 10,
                  overall_level: "Giỏi",
                  strengths: [],
                  weaknesses: [],
                  improvement_suggestions: [],
                  practice_directions: [],
                  evidence: [],
                },
              },
            ],
          }
        : undefined,
  };
}

describe("VideoQueuePanel", () => {
  it("supports inline student name editing, manual retry, auto-batch, and batch Excel export", () => {
    const onUpdateItemStudentNames = vi.fn();
    const onRetryItem = vi.fn();
    const onStartAutoBatch = vi.fn();
    const onExportBatchExcel = vi.fn();

    const items: VideoQueueItem[] = [
      makeItem("1", "an.mp4", "done", "Nguyễn An"),
      makeItem("2", "binh.mp4", "done", "Trần Bình"),
      makeItem("3", "chi.mp4", "error", ""),
    ];

    render(
      <VideoQueuePanel
        items={items}
        activeIndex={0}
        autoRunning={false}
        autoStatusText=""
        delaySeconds={5}
        onDelaySecondsChange={vi.fn()}
        isBusy={false}
        exportingBatch={false}
        onSelectItem={vi.fn()}
        onUpdateItemStudentNames={onUpdateItemStudentNames}
        onAddVideos={vi.fn()}
        onRemoveItem={vi.fn()}
        onClearQueue={vi.fn()}
        onStartAutoBatch={onStartAutoBatch}
        onStopAutoBatch={vi.fn()}
        onRetryItem={onRetryItem}
        onExportBatchExcel={onExportBatchExcel}
      />
    );

    expect(screen.getByText("Hàng đợi video (2/3 đã chấm)")).toBeInTheDocument();

    const inputs = screen.getAllByPlaceholderText(/Tên học sinh/);
    fireEvent.change(inputs[2], { target: { value: "Lê Chi" } });
    expect(onUpdateItemStudentNames).toHaveBeenCalledWith(2, "Lê Chi");

    fireEvent.click(screen.getByText("Thử lại"));
    expect(onRetryItem).toHaveBeenCalledWith(2);

    fireEvent.click(screen.getByText("Chạy tự động (1)"));
    expect(onStartAutoBatch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText("Xuất Excel (2)"));
    expect(onExportBatchExcel).toHaveBeenCalledTimes(1);
  });
});
