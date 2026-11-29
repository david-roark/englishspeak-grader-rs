import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Film,
  FolderOpen,
  LayoutList,
  Loader2,
  RefreshCw,
  Search,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import { HistoryTable } from "../components/HistoryTable";
import { LocalMediaPlayer } from "../components/LocalMediaPlayer";
import { ResultView } from "../components/ResultView";
import { SelectField } from "../components/SelectField";
import { Alert, Button, useToast } from "../components/ui";
import { api, TASK_LABELS } from "../lib/api";
import type { AssessmentDetail, AssessmentSummary } from "../lib/types";

type HistoryViewMode = "list" | "table";

const VIEW_MODE_STORAGE_KEY = "englishspeak.history_view_mode";
const PAGE_STEP = 200;

function loadSavedViewMode(): HistoryViewMode {
  try {
    const raw = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (raw === "list" || raw === "table") return raw;
  } catch {
    // ignore storage errors
  }
  return "list";
}

export function HistoryPage() {
  const toast = useToast();
  const [viewMode, setViewMode] = useState<HistoryViewMode>(() => loadSavedViewMode());
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_STEP);
  const [rows, setRows] = useState<AssessmentSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<AssessmentDetail | null>(null);
  const [videoAvailable, setVideoAvailable] = useState(false);
  const [videoOpen, setVideoOpen] = useState(true);
  const [err, setErr] = useState("");
  const [rubricFilter, setRubricFilter] = useState("");
  const [taskFilter, setTaskFilter] = useState("");
  const [checkedIds, setCheckedIds] = useState<Set<number>>(() => new Set());
  const [exportingBatch, setExportingBatch] = useState(false);

  const rubricOptions = useMemo(() => {
    const unique = Array.from(new Set(rows.map((r) => r.rubric_name))).sort((a, b) =>
      a.localeCompare(b, "vi")
    );
    return [
      { value: "", label: "Tất cả Rubric" },
      ...unique.map((name) => ({ value: name, label: name })),
    ];
  }, [rows]);

  const taskOptions = useMemo(() => {
    const unique = Array.from(new Set(rows.map((r) => r.task_type)));
    return [
      { value: "", label: "Tất cả loại bài" },
      ...unique.map((t) => ({ value: t, label: TASK_LABELS[t] ?? t })),
    ];
  }, [rows]);

  const filteredRows = useMemo(
    () =>
      rows.filter((r) => {
        if (rubricFilter && r.rubric_name !== rubricFilter) return false;
        if (taskFilter && r.task_type !== taskFilter) return false;
        return true;
      }),
    [rows, rubricFilter, taskFilter]
  );

  function toggleCheck(id: number) {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleCheckAllFiltered() {
    setCheckedIds((prev) => {
      const allSelected =
        filteredRows.length > 0 && filteredRows.every((r) => prev.has(r.id));
      const next = new Set(prev);
      if (allSelected) {
        for (const r of filteredRows) next.delete(r.id);
      } else {
        for (const r of filteredRows) next.add(r.id);
      }
      return next;
    });
  }

  async function handleBatchExport() {
    const targetIds =
      checkedIds.size > 0
        ? Array.from(checkedIds)
        : filteredRows.map((r) => r.id);
    if (targetIds.length === 0) {
      toast.warning("Chưa có bản ghi nào để xuất Excel tổng hợp.");
      return;
    }
    setExportingBatch(true);
    try {
      const savedPath = await api.exportBatchExcel(targetIds);
      toast.success(`Đã xuất bảng điểm tổng hợp: ${savedPath}`, "Xuất Excel thành công");
    } catch (e) {
      const msg = String(e);
      setErr(msg);
      toast.error(msg, "Lỗi xuất Excel tổng hợp");
    } finally {
      setExportingBatch(false);
    }
  }

  const requestSeqRef = useRef(0);
  const listScrollRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasMore = rows.length >= limit;

  const refresh = useCallback(async (q: string, nextLimit: number) => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setErr("");
    try {
      const list = await api.listAssessments(q, nextLimit);
      if (reqId === requestSeqRef.current) {
        setRows(list);
      }
    } catch (e) {
      if (reqId === requestSeqRef.current) {
        setErr(String(e));
      }
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh("", PAGE_STEP);
  }, [refresh]);

  useEffect(() => {
    if (viewMode === "list" && !selected && rows.length > 0) {
      void selectItem(rows[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, viewMode]);

  useEffect(() => {
    const vp = selected?.video_path;
    if (!vp) {
      setVideoAvailable(false);
      return;
    }
    let cancelled = false;
    setVideoAvailable(false);
    api
      .inspectFile(vp)
      .then(() => {
        if (!cancelled) setVideoAvailable(true);
      })
      .catch(() => {
        if (!cancelled) setVideoAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected?.id, selected?.video_path]);

  function handleSeekVideo(timestamp: string) {
    const parts = timestamp
      .trim()
      .split(":")
      .map((p) => Number(p));
    if (parts.some((n) => Number.isNaN(n))) return;
    const secs =
      parts.length === 2
        ? parts[0] * 60 + parts[1]
        : parts.length === 3
        ? parts[0] * 3600 + parts[1] * 60 + parts[2]
        : null;
    if (secs === null) return;
    setVideoOpen(true);
    requestAnimationFrame(() => {
      const el = videoRef.current;
      if (!el) return;
      el.currentTime = Math.max(0, secs);
      void el.play().catch(() => {});
    });
  }

  function changeViewMode(mode: HistoryViewMode) {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  }

  function handleQueryChange(val: string) {
    setQuery(val);
    setLimit(PAGE_STEP);
    void refresh(val, PAGE_STEP);
  }

  function handleLoadMore() {
    if (loading || !hasMore) return;
    const nextLimit = limit + PAGE_STEP;
    setLimit(nextLimit);
    void refresh(query, nextLimit);
  }

  function handleListScroll() {
    const el = listScrollRef.current;
    if (!el || loading || !hasMore) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom < 120) {
      handleLoadMore();
    }
  }

  async function selectItem(id: number, scrollToDetail = false) {
    setErr("");
    try {
      const detail = await api.getAssessment(id);
      setSelected(detail);
      if (scrollToDetail) {
        requestAnimationFrame(() => {
          detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      }
    } catch (e) {
      setErr(String(e));
    }
  }

  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);

  function handleDelete(id: number) {
    setDeleteTargetId(id);
  }

  async function executeDelete(id: number) {
    setDeleteTargetId(null);
    try {
      await api.deleteAssessment(id);
      if (selected?.id === id) setSelected(null);
      await refresh(query, limit);
      toast.success("Đã xóa bản ghi khỏi lịch sử.");
    } catch (e) {
      const msg = String(e);
      setErr(msg);
      toast.error(msg, "Không thể xóa bản ghi");
    }
  }

  return (
    <div className="space-y-4">
      {/* Unified Search & View Mode Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-line bg-card p-3 shadow-xs">
        <div className="flex min-w-[240px] flex-1 items-center gap-2">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-ink-subtle" />
            <input
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              placeholder="Tìm theo tên học sinh, video, rubric..."
              className="esg-input w-full py-1.5 pr-8 pl-9 text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => handleQueryChange("")}
                className="absolute top-2 right-2 rounded p-0.5 text-ink-subtle hover:bg-hover hover:text-ink-secondary"
                title="Xóa từ khóa tìm kiếm"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void refresh(query, limit)}
            className="rounded-lg border border-line p-2 text-ink-secondary hover:bg-hover"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <span className="hidden text-xs font-medium text-ink-muted sm:inline">
            {filteredRows.length}
            {hasMore ? "+" : ""} bản ghi
          </span>
        </div>

        {/* Filters & Batch Export */}
        <div className="flex flex-wrap items-center gap-2">
          <SelectField
            value={rubricFilter}
            onChange={setRubricFilter}
            options={rubricOptions}
            size="xs"
            className="min-w-[140px]"
            ariaLabel="Lọc theo Rubric"
          />
          <SelectField
            value={taskFilter}
            onChange={setTaskFilter}
            options={taskOptions}
            size="xs"
            className="min-w-[130px]"
            ariaLabel="Lọc theo loại bài"
          />
          {checkedIds.size > 0 && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() => setCheckedIds(new Set())}
            >
              Bỏ chọn ({checkedIds.size})
            </Button>
          )}
          <Button
            variant="soft"
            size="xs"
            loading={exportingBatch}
            disabled={filteredRows.length === 0 && checkedIds.size === 0}
            leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
            onClick={() => void handleBatchExport()}
            title="Xuất bảng điểm tổng hợp ra 1 file Excel"
          >
            Xuất Excel gộp (
            {checkedIds.size > 0 ? checkedIds.size : filteredRows.length})
          </Button>
        </div>

        {/* View Mode Switcher */}
        <div
          className="inline-flex items-center rounded-lg border border-line bg-subtle p-0.5"
          role="group"
          aria-label="Chế độ hiển thị lịch sử"
        >
          <button
            type="button"
            onClick={() => changeViewMode("list")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === "list"
                ? "bg-card text-accent-text shadow-xs"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <LayoutList className="h-3.5 w-3.5" />
            Danh sách
          </button>
          <button
            type="button"
            onClick={() => changeViewMode("table")}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              viewMode === "table"
                ? "bg-card text-accent-text shadow-xs"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Bảng
          </button>
        </div>
      </div>

      {err && <Alert tone="danger">{err}</Alert>}

      {viewMode === "table" ? (
        <div className="space-y-4">
          <HistoryTable
            rows={filteredRows}
            selectedId={selected?.id ?? null}
            loading={loading}
            hasMore={hasMore}
            checkedIds={checkedIds}
            onToggleCheck={toggleCheck}
            onToggleCheckAll={toggleCheckAllFiltered}
            onSelect={(id) => void selectItem(id, true)}
            onDelete={(id) => void handleDelete(id)}
            onLoadMore={handleLoadMore}
          />

          {selected && (
            <div ref={detailRef} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Chi tiết bản ghi #{selected.id} — {selected.video_name}
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-hover"
                >
                  <X className="h-3.5 w-3.5" />
                  Đóng chi tiết
                </button>
              </div>
              {videoAvailable && selected.video_path && (
                <div className="rounded-xl border border-line bg-card p-3.5 shadow-xs">
                  <button
                    type="button"
                    onClick={() => setVideoOpen((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-ink"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Film className="h-4 w-4 text-accent-text" />
                      Xem lại video bài nói ({selected.video_name})
                    </span>
                    {videoOpen ? (
                      <ChevronUp className="h-4 w-4 text-ink-subtle" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-ink-subtle" />
                    )}
                  </button>
                  {videoOpen && (
                    <div className="mt-2.5 space-y-2">
                      <LocalMediaPlayer
                        ref={videoRef}
                        path={selected.video_path}
                        kind="video"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-1.5 text-[11px] text-ink-secondary">
                        <code
                          className="min-w-0 flex-1 truncate"
                          title={selected.video_path}
                        >
                          {selected.video_path}
                        </code>
                        <button
                          type="button"
                          onClick={() => void api.revealInFolder(selected.video_path!)}
                          className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent-text hover:underline"
                        >
                          <FolderOpen className="h-3 w-3" />
                          Mở thư mục
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              <ResultView
                detail={selected}
                onDetailUpdated={(updated) => {
                  setSelected(updated);
                  void refresh(query, limit);
                }}
                onSeekVideo={videoAvailable ? handleSeekVideo : undefined}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-12">
          {/* Left list */}
          <div className="md:sticky md:top-16 md:col-span-5 xl:col-span-4 2xl:col-span-3">
            <div className="rounded-xl border border-line bg-card p-3 shadow-xs">
              <div
                ref={listScrollRef}
                onScroll={handleListScroll}
                className="max-h-[calc(100vh-14.5rem)] space-y-2 overflow-y-auto pr-1"
              >
                {filteredRows.length === 0 ? (
                  <p className="py-8 text-center text-xs text-ink-subtle">
                    {loading
                      ? "Đang tải dữ liệu..."
                      : "Không có bản ghi phù hợp với bộ lọc."}
                  </p>
                ) : (
                  filteredRows.map((r) => {
                    const active = selected?.id === r.id;
                    const checked = checkedIds.has(r.id);
                    return (
                      <div
                        key={r.id}
                        onClick={() => void selectItem(r.id)}
                        className={`cursor-pointer rounded-xl border p-3 transition ${
                          active
                            ? "border-accent-border-strong bg-accent-soft/60 shadow-2xs"
                            : "border-line hover:bg-hover"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleCheck(r.id)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Chọn bản ghi #${r.id}`}
                            className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-line accent-accent"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold text-ink">
                              {r.video_name}
                            </div>
                            <div className="mt-0.5 truncate text-xs font-semibold text-accent-text">
                              {r.student_names || `${r.student_count} học sinh`}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                              <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-ink-secondary">
                                {r.rubric_name}
                              </span>
                              <span>{r.created_at.replace("T", " ").slice(0, 16)}</span>
                            </div>
                            {r.task_summary && (
                              <p className="mt-1.5 line-clamp-2 text-xs text-ink-secondary">
                                {r.task_summary}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDelete(r.id);
                            }}
                            className="shrink-0 rounded-lg p-1 text-ink-subtle hover:bg-hover hover:text-danger-text"
                            title="Xóa bản ghi"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}

                {hasMore && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleLoadMore}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-subtle py-1.5 text-xs font-medium text-ink-secondary hover:bg-hover disabled:opacity-50"
                    >
                      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Tải thêm bản ghi
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right detail */}
          <div className="space-y-3 md:col-span-7 xl:col-span-8 2xl:col-span-9">
            {selected ? (
              <>
                {videoAvailable && selected.video_path && (
                  <div className="rounded-xl border border-line bg-card p-3.5 shadow-xs">
                    <button
                      type="button"
                      onClick={() => setVideoOpen((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 text-left text-xs font-bold text-ink"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Film className="h-4 w-4 text-accent-text" />
                        Xem lại video bài nói ({selected.video_name})
                      </span>
                      {videoOpen ? (
                        <ChevronUp className="h-4 w-4 text-ink-subtle" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-ink-subtle" />
                      )}
                    </button>
                    {videoOpen && (
                      <div className="mt-2.5 space-y-2">
                        <LocalMediaPlayer
                          ref={videoRef}
                          path={selected.video_path}
                          kind="video"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-subtle px-3 py-1.5 text-[11px] text-ink-secondary">
                          <code
                            className="min-w-0 flex-1 truncate"
                            title={selected.video_path}
                          >
                            {selected.video_path}
                          </code>
                          <button
                            type="button"
                            onClick={() => void api.revealInFolder(selected.video_path!)}
                            className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent-text hover:underline"
                          >
                            <FolderOpen className="h-3 w-3" />
                            Mở thư mục
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
                <ResultView
                  detail={selected}
                  onDetailUpdated={(updated) => {
                    setSelected(updated);
                    void refresh(query, limit);
                  }}
                  onSeekVideo={videoAvailable ? handleSeekVideo : undefined}
                />
              </>
            ) : (
              <div className="flex min-h-[300px] items-center justify-center rounded-2xl border border-dashed border-line bg-card/70 p-8 text-center text-sm text-ink-muted">
                Chọn một lần chấm bên trái để xem chi tiết, gán lại tên học sinh hoặc xuất lại Excel.
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTargetId !== null}
        title={`Xóa bản ghi chấm bài #${deleteTargetId ?? ""}?`}
        description="Bản ghi này sẽ bị xóa vĩnh viễn khỏi lịch sử SQLite và không thể khôi phục."
        confirmLabel="Xóa bản ghi"
        onConfirm={() => {
          if (deleteTargetId !== null) void executeDelete(deleteTargetId);
        }}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
