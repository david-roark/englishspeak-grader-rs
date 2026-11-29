import { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Loader2,
  Trash2,
} from "lucide-react";
import { LANG_LABELS, TASK_LABELS } from "../lib/api";
import type { AssessmentSummary } from "../lib/types";
import { Badge, Button } from "./ui";

type SortKey =
  | "id"
  | "video_name"
  | "student_names"
  | "rubric_name"
  | "model"
  | "created_at";

type SortDir = "asc" | "desc";

interface HistoryTableProps {
  rows: AssessmentSummary[];
  selectedId: number | null;
  loading: boolean;
  hasMore: boolean;
  checkedIds?: Set<number>;
  onToggleCheck?: (id: number) => void;
  onToggleCheckAll?: () => void;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  onLoadMore: () => void;
}

function formatDurationMs(ms: number | null): string | null {
  if (ms === null || ms <= 0) return null;
  const secs = ms / 1000;
  if (secs < 60) return `${secs.toFixed(1)}s`;
  const m = Math.floor(secs / 60);
  const s = Math.round(secs % 60);
  return `${m}m${s}s`;
}

export function HistoryTable({
  rows,
  selectedId,
  loading,
  hasMore,
  checkedIds,
  onToggleCheck,
  onToggleCheckAll,
  onSelect,
  onDelete,
  onLoadMore,
}: HistoryTableProps) {
  const selectable = Boolean(checkedIds && onToggleCheck);
  const allChecked =
    selectable && rows.length > 0 && rows.every((r) => checkedIds!.has(r.id));
  const [sortKey, setSortKey] = useState<SortKey>("id");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "id":
          cmp = a.id - b.id;
          break;
        case "video_name":
          cmp = a.video_name.localeCompare(b.video_name, "vi");
          break;
        case "student_names":
          cmp = (a.student_names || "").localeCompare(
            b.student_names || "",
            "vi"
          );
          break;
        case "rubric_name":
          cmp = a.rubric_name.localeCompare(b.rubric_name, "vi");
          break;
        case "model":
          cmp = a.model.localeCompare(b.model);
          break;
        case "created_at":
          cmp = a.created_at.localeCompare(b.created_at);
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "id" || key === "created_at" ? "desc" : "asc");
    }
  }

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el || loading || !hasMore) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom < 120) {
      onLoadMore();
    }
  }

  function renderSortHeader(label: string, key: SortKey, alignRight = false) {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className={`inline-flex items-center gap-1 font-semibold uppercase tracking-wider transition-colors hover:text-accent-text ${
          alignRight ? "justify-end" : ""
        } ${active ? "text-accent-text" : "text-ink-muted"}`}
      >
        <span>{label}</span>
        {active ? (
          sortDir === "asc" ? (
            <ArrowUp className="h-3 w-3 shrink-0" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-45" />
        )}
      </button>
    );
  }

  return (
    <div className="esg-card overflow-hidden">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="max-h-[calc(100vh-14.5rem)] overflow-auto"
      >
        <table className="w-full min-w-[880px] border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-line bg-subtle/95 backdrop-blur-xs">
            <tr className="text-[11px]">
              {selectable && (
                <th className="w-10 px-3 py-3">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={() => onToggleCheckAll?.()}
                    aria-label="Chọn tất cả bản ghi đang hiển thị"
                    className="h-3.5 w-3.5 rounded border-line accent-accent"
                  />
                </th>
              )}
              <th className="w-16 px-3.5 py-3">{renderSortHeader("#", "id")}</th>
              <th className="min-w-[220px] px-3.5 py-3">
                {renderSortHeader("Video / Tóm tắt", "video_name")}
              </th>
              <th className="min-w-[170px] px-3.5 py-3">
                {renderSortHeader("Học sinh", "student_names")}
              </th>
              <th className="min-w-[140px] px-3.5 py-3">
                {renderSortHeader("Rubric", "rubric_name")}
              </th>
              <th className="min-w-[130px] px-3.5 py-3 font-semibold uppercase tracking-wider text-ink-muted">
                Loại / Ngôn ngữ
              </th>
              <th className="min-w-[130px] px-3.5 py-3">
                {renderSortHeader("Model", "model")}
              </th>
              <th className="min-w-[145px] px-3.5 py-3">
                {renderSortHeader("Thời gian chấm", "created_at")}
              </th>
              <th className="w-24 px-3.5 py-3 text-right font-semibold uppercase tracking-wider text-ink-muted">
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-line-subtle">
            {sortedRows.length === 0 ? (
              <tr>
                <td
                  colSpan={selectable ? 9 : 8}
                  className="px-4 py-14 text-center text-sm text-ink-subtle"
                >
                  {loading
                    ? "Đang tải dữ liệu..."
                    : "Không tìm thấy bản ghi lịch sử nào."}
                </td>
              </tr>
            ) : (
              sortedRows.map((r) => {
                const active = selectedId === r.id;
                const procTime = formatDurationMs(r.duration_ms);
                return (
                  <tr
                    key={r.id}
                    onClick={() => onSelect(r.id)}
                    className={`cursor-pointer transition-colors ${
                      active ? "bg-accent-soft/75" : "hover:bg-hover"
                    }`}
                  >
                    {selectable && (
                      <td
                        className="px-3 py-3 align-top"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={checkedIds!.has(r.id)}
                          onChange={() => onToggleCheck?.(r.id)}
                          aria-label={`Chọn bản ghi #${r.id}`}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-line accent-accent"
                        />
                      </td>
                    )}
                    <td className="px-3.5 py-3 align-top font-mono text-xs font-semibold tabular-nums text-ink-muted">
                      #{r.id}
                    </td>

                    <td className="max-w-[280px] px-3.5 py-3 align-top">
                      <div
                        className={`truncate text-[13px] font-bold ${
                          active ? "text-accent-strong" : "text-ink"
                        }`}
                        title={r.video_name}
                      >
                        {r.video_name}
                      </div>
                      {r.task_summary && (
                        <p
                          className="mt-0.5 line-clamp-2 text-xs leading-snug text-ink-muted"
                          title={r.task_summary}
                        >
                          {r.task_summary}
                        </p>
                      )}
                    </td>

                    <td className="max-w-[220px] px-3.5 py-3 align-top">
                      <div className="flex items-start gap-1.5">
                        <Badge tone="accent" className="shrink-0">
                          {r.student_count} HS
                        </Badge>
                        <span
                          className="line-clamp-2 text-xs font-medium text-ink"
                          title={r.student_names || `${r.student_count} học sinh`}
                        >
                          {r.student_names || `${r.student_count} học sinh`}
                        </span>
                      </div>
                    </td>

                    <td className="max-w-[180px] px-3.5 py-3 align-top">
                      <span
                        className="line-clamp-2 text-xs font-medium text-ink-secondary"
                        title={r.rubric_name}
                      >
                        {r.rubric_name}
                      </span>
                    </td>

                    <td className="px-3.5 py-3 align-top text-xs text-ink-secondary">
                      <div className="truncate font-medium">
                        {TASK_LABELS[r.task_type] ?? r.task_type}
                      </div>
                      <div className="text-[11px] text-ink-subtle">
                        {LANG_LABELS[r.feedback_lang] ?? r.feedback_lang}
                      </div>
                    </td>

                    <td className="max-w-[160px] px-3.5 py-3 align-top">
                      <span
                        className="inline-block max-w-full truncate rounded-md border border-line/70 bg-muted/80 px-2 py-0.5 font-mono text-[11px] text-ink-secondary"
                        title={r.model}
                      >
                        {r.model}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-3.5 py-3 align-top text-xs text-ink-secondary">
                      <div className="font-mono tabular-nums">
                        {r.created_at.replace("T", " ")}
                      </div>
                      {procTime && (
                        <div className="text-[11px] tabular-nums text-ink-subtle">
                          Xử lý: {procTime}
                        </div>
                      )}
                    </td>

                    <td className="px-3.5 py-3 text-right align-top">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(r.id);
                          }}
                          className={`rounded-lg p-1.5 transition-colors ${
                            active
                              ? "bg-accent text-inverse"
                              : "text-ink-muted hover:bg-accent-soft hover:text-accent-text"
                          }`}
                          title="Xem chi tiết"
                          aria-label="Xem chi tiết"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(r.id);
                          }}
                          className="rounded-lg p-1.5 text-ink-subtle transition-colors hover:bg-danger-soft hover:text-danger-text"
                          title="Xóa bản ghi"
                          aria-label="Xóa bản ghi"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {hasMore && (
          <div className="flex items-center justify-center border-t border-line-subtle bg-subtle/60 py-3">
            <Button
              variant="secondary"
              size="xs"
              disabled={loading}
              onClick={onLoadMore}
              leftIcon={
                loading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : undefined
              }
            >
              Tải thêm bản ghi
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
