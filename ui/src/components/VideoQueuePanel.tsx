import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  INTER_VIDEO_DELAY_OPTIONS,
  MAX_AUTO_RETRIES,
  type VideoQueueItem,
} from "../lib/queueHelpers";
import { SelectField } from "./SelectField";
import { Button } from "./ui";

interface VideoQueuePanelProps {
  items: VideoQueueItem[];
  activeIndex: number;
  autoRunning: boolean;
  autoStatusText: string;
  delaySeconds: number;
  onDelaySecondsChange: (secs: number) => void;
  isBusy: boolean;
  exportingBatch: boolean;
  onSelectItem: (index: number) => void;
  onUpdateItemStudentNames: (index: number, studentNames: string) => void;
  onAddVideos: () => void;
  onRemoveItem: (index: number) => void;
  onClearQueue: () => void;
  onStartAutoBatch: () => void;
  onStopAutoBatch: () => void;
  onRetryItem: (index: number) => void;
  onExportBatchExcel: () => void;
}

function formatItemScoreSummary(item: VideoQueueItem): string {
  const students = item.detail?.students;
  if (!students || students.length === 0) return "Đã chấm";
  if (students.length === 1) {
    const s = students[0].assessment;
    return `${s.total_score}/${s.max_total_score}đ`;
  }
  return `${students.length} HS`;
}

export function VideoQueuePanel({
  items,
  activeIndex,
  autoRunning,
  autoStatusText,
  delaySeconds,
  onDelaySecondsChange,
  isBusy,
  exportingBatch,
  onSelectItem,
  onUpdateItemStudentNames,
  onAddVideos,
  onRemoveItem,
  onClearQueue,
  onStartAutoBatch,
  onStopAutoBatch,
  onRetryItem,
  onExportBatchExcel,
}: VideoQueuePanelProps) {
  const doneCount = items.filter((it) => it.status === "done").length;
  const remainingCount = items.filter((it) => it.status !== "done").length;

  return (
    <div className="esg-card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
            Hàng đợi video ({doneCount}/{items.length} đã chấm)
          </h3>
          {autoStatusText && (
            <p className="mt-0.5 text-xs font-medium text-accent-text">
              {autoStatusText}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            disabled={autoRunning || isBusy}
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onAddVideos}
          >
            Thêm video
          </Button>
          {items.length > 1 && (
            <Button
              variant="ghost"
              size="xs"
              disabled={autoRunning || isBusy}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={onClearQueue}
              title="Xóa toàn bộ hàng đợi"
            >
              Xóa hết
            </Button>
          )}
        </div>
      </div>

      {/* Controls: Delay & Auto-batch */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-subtle/60 p-2.5">
        <div className="flex items-center gap-2 text-xs text-ink-secondary">
          <Clock className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
          <span className="shrink-0">Nghỉ giữa bài:</span>
          <SelectField
            value={String(delaySeconds)}
            onChange={(val) => onDelaySecondsChange(Number(val))}
            options={INTER_VIDEO_DELAY_OPTIONS}
            disabled={autoRunning}
            size="xs"
            className="w-40"
            ariaLabel="Thời gian nghỉ giữa các video"
            title="Thời gian nghỉ giữa các video để tránh lỗi 429 Rate Limit"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {doneCount >= 2 && (
            <Button
              variant="secondary"
              size="xs"
              disabled={exportingBatch || autoRunning}
              leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
              onClick={onExportBatchExcel}
              title="Xuất 1 file Excel tổng hợp cho tất cả bài đã chấm"
            >
              {exportingBatch ? "Đang xuất..." : `Xuất Excel (${doneCount})`}
            </Button>
          )}

          {autoRunning ? (
            <Button
              variant="danger"
              size="xs"
              leftIcon={<Square className="h-3 w-3 fill-current" />}
              onClick={onStopAutoBatch}
            >
              Dừng tự động
            </Button>
          ) : (
            remainingCount > 0 && (
              <Button
                variant="primary"
                size="xs"
                disabled={isBusy}
                leftIcon={<Play className="h-3 w-3 fill-current" />}
                onClick={onStartAutoBatch}
                title={`Tự động chấm lần lượt ${remainingCount} video chưa xong (tự retry tối đa ${MAX_AUTO_RETRIES} lần nếu lỗi mạng/429)`}
              >
                Chạy tự động ({remainingCount})
              </Button>
            )
          )}
        </div>
      </div>

      {/* Queue list */}
      <div className="max-h-56 divide-y divide-line-subtle overflow-y-auto rounded-xl border border-line-subtle bg-card/60">
        {items.map((item, idx) => {
          const isActive = idx === activeIndex;
          return (
            <div
              key={item.id}
              onClick={() => {
                if (!autoRunning && !isBusy) onSelectItem(idx);
              }}
              className={`space-y-1.5 px-3 py-2.5 text-xs transition ${
                isActive
                  ? "bg-accent-soft/60 font-medium text-ink"
                  : "hover:bg-hover/60"
              } ${!autoRunning && !isBusy ? "cursor-pointer" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="w-5 shrink-0 font-mono text-[11px] text-ink-muted">
                    {idx + 1}.
                  </span>
                  {item.status === "done" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success-text" />
                  ) : item.status === "grading" || item.status === "waiting" ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent-text" />
                  ) : item.status === "error" || item.status === "cancelled" ? (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger-text" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-ink" title={item.file.path}>
                      {item.file.name}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {item.status === "done" && (
                    <span className="rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success-text">
                      {formatItemScoreSummary(item)}
                    </span>
                  )}
                  {item.status === "grading" && (
                    <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">
                      {item.attempts > 1
                        ? `Thử lại ${item.attempts - 1}/${MAX_AUTO_RETRIES}`
                        : "Đang chấm"}
                    </span>
                  )}
                  {item.status === "waiting" && (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-text">
                      Đang chờ
                    </span>
                  )}
                  {(item.status === "error" || item.status === "cancelled") && (
                    <button
                      type="button"
                      disabled={autoRunning || isBusy}
                      onClick={(e) => {
                        e.stopPropagation();
                        onRetryItem(idx);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-card px-2 py-0.5 text-[11px] font-semibold text-ink hover:border-accent-border hover:text-accent-text disabled:opacity-50"
                      title="Chấm lại video này thủ công"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Thử lại
                    </button>
                  )}
                  {item.status !== "grading" &&
                    item.status !== "waiting" &&
                    items.length > 1 && (
                      <button
                        type="button"
                        disabled={autoRunning || isBusy}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveItem(idx);
                        }}
                        className="rounded p-0.5 text-ink-muted hover:bg-hover hover:text-danger-text disabled:opacity-40"
                        aria-label={`Xóa ${item.file.name} khỏi hàng đợi`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                </div>
              </div>

              <div className="pl-7">
                <input
                  type="text"
                  value={item.studentNames}
                  disabled={autoRunning || item.status === "grading"}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) =>
                    onUpdateItemStudentNames(idx, e.target.value)
                  }
                  placeholder="Tên học sinh (VD: Nguyễn Minh Anh — để trống = tự nhận diện)"
                  title="Nhập tên học sinh cho video này (để trống nếu muốn AI tự nhận diện)"
                  className="esg-input w-full px-2.5 py-1.5 text-xs"
                />
                {item.error && (
                  <div
                    className="mt-1 truncate text-[11px] text-danger-text"
                    title={item.error}
                  >
                    {item.error}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
