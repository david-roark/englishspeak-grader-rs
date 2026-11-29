import { useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { RubricPromptPreview } from "../components/RubricPromptPreview";
import { SelectField } from "../components/SelectField";
import { useToast } from "../components/ui";
import { api } from "../lib/api";
import {
  buildThreeLevelTemplate,
  computeRubricMaxTotal,
  formatRubricScoringSummary,
  formatScoreNum,
  getCriterionWeight,
  getTotalWeight,
  slugifyRubricId,
} from "../lib/rubricUtils";
import type {
  Criterion,
  CriterionLevel,
  PromptProfile,
  Rubric,
} from "../lib/types";

interface RubricsPageProps {
  rubrics: Rubric[];
  promptProfiles: PromptProfile[];
  activePromptProfileId: string;
  onRubricsChanged: (next: Rubric[]) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const SCORING_MODE_OPTIONS = [
  {
    value: "sum",
    label: "Cộng tổng điểm các tiêu chí",
    badge: "Tổng",
  },
  {
    value: "weighted_avg",
    label: "Trung bình có trọng số (quy về thang mục tiêu)",
    badge: "TB%",
  },
];

const ROUNDING_OPTIONS = [
  { value: "", label: "Không làm tròn (2 chữ số thập phân)" },
  { value: "0.5", label: "Làm tròn bước 0.5 (chuẩn IELTS / phổ thông)" },
  { value: "0.25", label: "Làm tròn bước 0.25" },
  { value: "0.1", label: "Làm tròn bước 0.1" },
  { value: "1", label: "Làm tròn số nguyên (bước 1)" },
];

const emptyCriterion = (): Criterion => ({
  name: "",
  description: "",
  min_score: 0,
  max_score: 10,
  weight: 1,
  levels: [],
});

function parseNumberOr(raw: string, fallback: number): number {
  if (raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function RubricsPage({
  rubrics,
  promptProfiles,
  activePromptProfileId,
  onRubricsChanged,
  onDirtyChange,
}: RubricsPageProps) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string>(rubrics[0]?.id ?? "");

  // Editor mode & form state
  const [editingOriginalId, setEditingOriginalId] = useState<string | null>(null);
  const [customIdEnabled, setCustomIdEnabled] = useState(false);
  const [id, setId] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [scaleNote, setScaleNote] = useState("");
  const [scoringMode, setScoringMode] = useState<"sum" | "weighted_avg">("weighted_avg");
  const [targetScale, setTargetScale] = useState<number>(10);
  const [roundingStep, setRoundingStep] = useState<string>("0.5");
  const [criteria, setCriteria] = useState<Criterion[]>([
    { ...emptyCriterion(), name: "Nội dung & Ý tưởng", weight: 30 },
    { ...emptyCriterion(), name: "Từ vựng & Ngữ pháp", weight: 30 },
    { ...emptyCriterion(), name: "Phát âm & Ngữ điệu", weight: 20 },
    { ...emptyCriterion(), name: "Trôi chảy & Tương tác", weight: 20 },
  ]);
  const [expandedLevels, setExpandedLevels] = useState<Record<number, boolean>>({});

  // UI feedback & prompt preview
  const [previewOpen, setPreviewOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  const selected = rubrics.find((r) => r.id === selectedId) ?? rubrics[0];

  const draftRubric: Rubric = useMemo(() => {
    const cleanCriteria = criteria
      .filter((c) => c.name.trim() !== "")
      .map((c) => ({
        name: c.name.trim(),
        description: c.description.trim(),
        min_score: Number.isFinite(c.min_score) ? c.min_score : 0,
        max_score: Number.isFinite(c.max_score) ? c.max_score : 10,
        weight: getCriterionWeight(c),
        levels: (c.levels ?? []).filter(
          (l) => l.label.trim() !== "" || l.description.trim() !== ""
        ),
      }));

    return {
      id: (id || slugifyRubricId(name)).trim() || "rubric_moi",
      name: name.trim() || "Rubric mới",
      description: description.trim(),
      scale_note: scaleNote.trim(),
      is_builtin: false,
      scoring_mode: scoringMode,
      target_scale:
        scoringMode === "weighted_avg" && Number.isFinite(targetScale) && targetScale > 0
          ? targetScale
          : null,
      rounding_step: roundingStep ? Number(roundingStep) : null,
      criteria: cleanCriteria,
    };
  }, [id, name, description, scaleNote, scoringMode, targetScale, roundingStep, criteria]);

  const draftMaxTotal = useMemo(
    () => computeRubricMaxTotal(draftRubric),
    [draftRubric]
  );
  const totalWeight = useMemo(() => getTotalWeight(criteria), [criteria]);

  function loadForEdit(r: Rubric) {
    setRightMode("editor");
    setMsg("");
    setErr("");
    setEditingOriginalId(r.id);
    setCustomIdEnabled(true);
    setId(r.id);
    setName(r.name);
    setDescription(r.description);
    setScaleNote(r.scale_note);
    setScoringMode(r.scoring_mode === "weighted_avg" ? "weighted_avg" : "sum");
    setTargetScale(
      typeof r.target_scale === "number" && r.target_scale > 0
        ? r.target_scale
        : 10
    );
    setRoundingStep(
      typeof r.rounding_step === "number" && r.rounding_step > 0
        ? String(r.rounding_step)
        : ""
    );
    setCriteria(
      r.criteria.map((c) => ({
        ...c,
        weight: getCriterionWeight(c),
        levels: (c.levels ?? []).map((l) => ({ ...l })),
      }))
    );
    setExpandedLevels({});
  }

  function resetForm() {
    setEditingOriginalId(null);
    setCustomIdEnabled(false);
    setId("");
    setName("");
    setDescription("");
    setScaleNote("");
    setScoringMode("weighted_avg");
    setTargetScale(10);
    setRoundingStep("0.5");
    setCriteria([
      { ...emptyCriterion(), name: "Nội dung & Ý tưởng", weight: 30 },
      { ...emptyCriterion(), name: "Từ vựng & Ngữ pháp", weight: 30 },
      { ...emptyCriterion(), name: "Phát âm & Ngữ điệu", weight: 20 },
      { ...emptyCriterion(), name: "Trôi chảy & Tương tác", weight: 20 },
    ]);
    setExpandedLevels({});
    setMsg("");
    setErr("");
  }

  function handleNameChange(val: string) {
    setName(val);
    if (!editingOriginalId && !customIdEnabled) {
      setId(val.trim() ? slugifyRubricId(val) : "");
    }
  }

  async function handleSave() {
    setMsg("");
    setErr("");
    const effectiveId = (id || slugifyRubricId(name)).trim();
    if (!effectiveId || !name.trim()) {
      setErr("Cần nhập tên hiển thị (và mã rubric).");
      return;
    }
    if (draftRubric.criteria.length === 0) {
      setErr("Cần ít nhất 1 tiêu chí có tên.");
      return;
    }

    setSaving(true);
    try {
      const updated = await api.saveCustomRubric({
        ...draftRubric,
        id: effectiveId,
      });
      onRubricsChanged(updated);
      setSelectedId(effectiveId);
      setEditingOriginalId(effectiveId);
      setId(effectiveId);
      const successMsg = `Đã lưu rubric '${name.trim()}' (${draftRubric.criteria.length} tiêu chí, ${formatRubricScoringSummary(
        draftRubric
      )}).`;
      setMsg(`✅ ${successMsg}`);
      toast.success(successMsg);
    } catch (e) {
      const errMsg = String(e);
      setErr(errMsg);
      toast.error(errMsg, "Lỗi lưu rubric");
    } finally {
      setSaving(false);
    }
  }

  async function handleClone(r: Rubric) {
    const suggestedId = `${r.id}_copy_${Date.now().toString().slice(-4)}`;
    const suggestedName = `${r.name} (Bản sao)`;
    setMsg("");
    setErr("");
    try {
      const updated = await api.cloneRubric(r.id, suggestedId, suggestedName);
      onRubricsChanged(updated);
      setSelectedId(suggestedId);
      const cloned = updated.find((x) => x.id === suggestedId);
      if (cloned) loadForEdit(cloned);
      const cloneMsg = `Đã nhân bản '${r.name}' thành '${suggestedName}'.`;
      setMsg(`✅ ${cloneMsg} Bạn có thể chỉnh sửa bên phải.`);
      toast.success(cloneMsg);
    } catch (e) {
      const errMsg = String(e);
      setErr(errMsg);
      toast.error(errMsg, "Lỗi nhân bản rubric");
    }
  }

  const [deleteTarget, setDeleteTarget] = useState<Rubric | null>(null);
  const [rightMode, setRightMode] = useState<"detail" | "editor">("detail");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    onDirtyChange?.(rightMode === "editor");
    return () => onDirtyChange?.(false);
  }, [rightMode, onDirtyChange]);

  function handleDelete(r: Rubric) {
    setDeleteTarget(r);
  }

  async function executeDelete(r: Rubric) {
    setDeleteTarget(null);
    setMsg("");
    setErr("");
    try {
      const updated = await api.deleteCustomRubric(r.id);
      onRubricsChanged(updated);
      if (selectedId === r.id) {
        setSelectedId(updated[0]?.id ?? "");
      }
      if (editingOriginalId === r.id) {
        resetForm();
      }
      setMsg(`✅ Đã xóa rubric '${r.name}'.`);
      toast.success(`Đã xóa rubric '${r.name}'.`);
    } catch (e) {
      const errMsg = String(e);
      setErr(errMsg);
      toast.error(errMsg, "Không thể xóa rubric");
    }
  }

  function updateRow(idx: number, patch: Partial<Criterion>) {
    setCriteria((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  }

  function moveRow(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= criteria.length) return;
    setCriteria((prev) => {
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
    setExpandedLevels({});
  }

  function updateLevel(
    cIdx: number,
    lIdx: number,
    patch: Partial<CriterionLevel>
  ) {
    setCriteria((prev) =>
      prev.map((row, i) => {
        if (i !== cIdx) return row;
        const nextLevels = [...(row.levels ?? [])];
        nextLevels[lIdx] = { ...nextLevels[lIdx], ...patch };
        return { ...row, levels: nextLevels };
      })
    );
  }

  function addLevel(cIdx: number) {
    setCriteria((prev) =>
      prev.map((row, i) => {
        if (i !== cIdx) return row;
        return {
          ...row,
          levels: [
            ...(row.levels ?? []),
            { label: "", score_range: "", description: "" },
          ],
        };
      })
    );
    setExpandedLevels((prev) => ({ ...prev, [cIdx]: true }));
  }

  function applyLevelTemplate(cIdx: number) {
    setCriteria((prev) =>
      prev.map((row, i) =>
        i === cIdx
          ? {
              ...row,
              levels: buildThreeLevelTemplate(row.min_score, row.max_score),
            }
          : row
      )
    );
    setExpandedLevels((prev) => ({ ...prev, [cIdx]: true }));
  }

  function removeLevel(cIdx: number, lIdx: number) {
    setCriteria((prev) =>
      prev.map((row, i) => {
        if (i !== cIdx) return row;
        return {
          ...row,
          levels: (row.levels ?? []).filter((_, j) => j !== lIdx),
        };
      })
    );
  }

  return (
    <div className="space-y-4">
      {previewOpen && (
        <RubricPromptPreview
          selectedRubric={selected}
          draftRubric={draftRubric}
          draftHasCriteria={draftRubric.criteria.length > 0}
          promptProfiles={promptProfiles}
          activePromptProfileId={activePromptProfileId}
          onClose={() => setPreviewOpen(false)}
        />
      )}

      <div className="grid items-start gap-4 md:grid-cols-12">
        {/* Left: Full-height Rubric List */}
        <div className="md:sticky md:top-4 md:col-span-5 xl:col-span-4">
          <div className="rounded-xl border border-line bg-card p-3.5 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-ink">
                Danh sách Rubric ({rubrics.length})
              </h2>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setRightMode("editor");
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-inverse shadow-xs hover:bg-accent-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo mới
              </button>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm nhanh rubric..."
                className="w-full rounded-lg border border-line bg-subtle/70 py-1.5 pl-8 pr-3 text-xs focus:border-accent focus:bg-card focus:outline-none"
              />
            </div>

            <div className="mt-2.5 max-h-[calc(100vh-220px)] space-y-2 overflow-y-auto pr-1">
              {rubrics
                .filter((r) => {
                  const q = searchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    r.name.toLowerCase().includes(q) ||
                    r.description.toLowerCase().includes(q)
                  );
                })
                .map((r) => {
                  const active = selected?.id === r.id;
                  return (
                    <div
                      key={r.id}
                      onClick={() => {
                        setSelectedId(r.id);
                        setRightMode("detail");
                      }}
                      className={`cursor-pointer rounded-xl border p-3 transition ${
                        active
                          ? "border-accent-border-strong bg-accent-soft/60 shadow-2xs"
                          : "border-line hover:bg-hover"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-ink">
                              {r.name}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                r.is_builtin
                                  ? "bg-muted text-ink-secondary"
                                  : "bg-accent-soft-hover text-accent-text"
                              }`}
                            >
                              {r.is_builtin ? "Mặc định" : "Tùy chỉnh"}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs text-ink-muted">
                            {r.criteria.length} tiêu chí ·{" "}
                            <span className="font-medium text-accent-text">
                              {formatRubricScoringSummary(r)}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleClone(r);
                            }}
                            className="rounded-lg p-1.5 text-ink-muted hover:bg-hover hover:text-accent-text"
                            title="Nhân bản để tùy chỉnh từ mẫu này"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          {!r.is_builtin && (
                            <>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  loadForEdit(r);
                                }}
                                className="rounded-lg p-1.5 text-ink-muted hover:bg-hover hover:text-accent-text"
                                title="Chỉnh sửa rubric này"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDelete(r);
                                }}
                                className="rounded-lg p-1.5 text-ink-muted hover:bg-hover hover:text-danger-text"
                                title="Xóa rubric"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Right: Detail View OR Create/Edit Form */}
        <div className="md:col-span-7 xl:col-span-8">
          {rightMode === "detail" && selected ? (
            <div className="rounded-xl border border-line bg-card p-5 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line-subtle pb-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-ink">
                      {selected.name}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        selected.is_builtin
                          ? "bg-muted text-ink-secondary"
                          : "bg-accent-soft-hover text-accent-text"
                      }`}
                    >
                      {selected.is_builtin ? "Mặc định" : "Tùy chỉnh"}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-accent-text">
                    {selected.criteria.length} tiêu chí ·{" "}
                    {formatRubricScoringSummary(selected)}
                  </div>
                  {selected.description && (
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      {selected.description}
                    </p>
                  )}
                  {selected.scale_note && (
                    <p className="mt-1 text-xs italic text-ink-muted">
                      Thang điểm: {selected.scale_note}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-accent-border bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text hover:bg-accent-soft-hover"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Xem Prompt AI
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleClone(selected)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-1.5 text-xs font-semibold text-ink-secondary hover:bg-hover"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Nhân bản
                  </button>
                  {!selected.is_builtin && (
                    <>
                      <button
                        type="button"
                        onClick={() => loadForEdit(selected)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-inverse hover:bg-accent-hover"
                      >
                        <Edit className="h-3.5 w-3.5" />
                        Chỉnh sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(selected)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-danger-border bg-card px-2.5 py-1.5 text-xs font-semibold text-danger-text hover:bg-danger-soft"
                        title="Xóa rubric"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Criteria Breakdown Cards */}
              <div className="mt-4 space-y-2.5">
                {selected.criteria.map((c, i) => {
                  const selTotalW = getTotalWeight(selected.criteria);
                  const pct = Math.round(
                    (getCriterionWeight(c) / selTotalW) * 100
                  );
                  return (
                    <div
                      key={i}
                      className="rounded-xl border border-line-subtle bg-subtle/70 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft-hover text-[11px] font-bold text-accent-text">
                            {i + 1}
                          </span>
                          <span className="text-sm font-bold text-ink">
                            {c.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {selected.scoring_mode === "weighted_avg" && (
                            <span className="rounded-full bg-card px-2 py-0.5 font-mono font-semibold text-ink-secondary ring-1 ring-line">
                              Trọng số {pct}%
                            </span>
                          )}
                          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent-text">
                            {formatScoreNum(c.min_score)}–{formatScoreNum(c.max_score)}đ
                          </span>
                        </div>
                      </div>

                      {c.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                          {c.description}
                        </p>
                      )}

                      {c.levels && c.levels.length > 0 && (
                        <div className="mt-2.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                          {c.levels.map((lv, li) => (
                            <div
                              key={li}
                              className="rounded-lg border border-line/80 bg-card p-2 text-[11px]"
                            >
                              <div className="font-bold text-ink">
                                {lv.label}
                                {lv.score_range ? (
                                  <span className="ml-1 font-mono text-accent-text">
                                    ({lv.score_range})
                                  </span>
                                ) : null}
                              </div>
                              {lv.description && (
                                <p className="mt-0.5 text-ink-muted">
                                  {lv.description}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-card p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line-subtle pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-ink">
                      {editingOriginalId
                        ? `Đang chỉnh sửa: ${name || editingOriginalId}`
                        : "Tạo Rubric mới"}
                    </h2>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        editingOriginalId
                          ? "bg-accent-soft-hover text-accent-text"
                          : "bg-success-soft text-success-text"
                      }`}
                    >
                      {editingOriginalId ? "Chế độ chỉnh sửa" : "Tạo mới"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Thiết kế tiêu chí, trọng số, mô tả các mức đạt và cách quy điểm tổng phù hợp cho lớp học.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      previewOpen
                        ? "border-accent-border-strong bg-accent-soft text-accent-text"
                        : "border-line text-ink-secondary hover:bg-hover"
                    }`}
                  >
                    {previewOpen ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {previewOpen ? "Ẩn xem trước Prompt" : "Xem trước Prompt gửi AI"}
                  </button>
                  {selected && (
                    <button
                      type="button"
                      onClick={() => setRightMode("detail")}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-accent-border-strong bg-accent-soft px-3 py-1.5 text-xs font-semibold text-accent-text shadow-2xs transition hover:bg-accent-soft-hover"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Quay lại
                    </button>
                  )}
                </div>
              </div>

            {/* Name + Optional Slug ID */}
            <div className="mt-4 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-7">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Tên hiển thị Rubric
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="VD: Kiểm tra nói Giữa kỳ Lớp 10 (thang 10)"
                  className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-accent focus:outline-none"
                />
              </div>

              <div className="sm:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-ink-secondary">
                    Mã định danh (tự động)
                  </label>
                  {!editingOriginalId && (
                    <button
                      type="button"
                      onClick={() => setCustomIdEnabled((v) => !v)}
                      className="text-[11px] font-medium text-accent-text hover:underline"
                    >
                      {customIdEnabled ? "Tự sinh từ tên" : "Sửa mã ID"}
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={id}
                  disabled={Boolean(editingOriginalId) || !customIdEnabled}
                  onChange={(e) => setId(e.target.value)}
                  placeholder="Tu_dong_sinh_tu_ten"
                  className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-mono text-xs disabled:bg-subtle disabled:text-ink-muted"
                />
              </div>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Mô tả mục đích sử dụng
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="VD: Dùng chấm bài thuyết trình dự án Unit 4"
                  className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-secondary">
                  Ghi chú thang điểm (tùy chọn)
                </label>
                <input
                  type="text"
                  value={scaleNote}
                  onChange={(e) => setScaleNote(e.target.value)}
                  placeholder="VD: Quy về thang 10, làm tròn 0.5"
                  className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Scoring Mode & Scale Configuration */}
            <div className="mt-4 rounded-xl border border-line bg-subtle/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                  Cách tính điểm tổng &amp; Làm tròn
                </span>
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent-text">
                  Điểm tối đa: {formatScoreNum(draftMaxTotal)}
                  {scoringMode === "weighted_avg"
                    ? ` · Tổng trọng số nhập: ${formatScoreNum(totalWeight)}`
                    : ""}
                </span>
              </div>

              <div className="mt-2.5 grid gap-3 sm:grid-cols-12">
                <div
                  className={
                    scoringMode === "weighted_avg"
                      ? "sm:col-span-5"
                      : "sm:col-span-7"
                  }
                >
                  <label className="block text-[11px] font-semibold text-ink-secondary">
                    Phương thức tính tổng
                  </label>
                  <SelectField
                    value={scoringMode}
                    onChange={(v) =>
                      setScoringMode(v === "weighted_avg" ? "weighted_avg" : "sum")
                    }
                    options={SCORING_MODE_OPTIONS}
                    size="sm"
                    className="mt-1 w-full"
                  />
                </div>

                {scoringMode === "weighted_avg" && (
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-ink-secondary">
                      Thang điểm đích
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={targetScale}
                      onChange={(e) =>
                        setTargetScale(parseNumberOr(e.target.value, 10))
                      }
                      className="mt-1 w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-sm"
                    />
                  </div>
                )}

                <div
                  className={
                    scoringMode === "weighted_avg"
                      ? "sm:col-span-4"
                      : "sm:col-span-5"
                  }
                >
                  <label className="block text-[11px] font-semibold text-ink-secondary">
                    Bước làm tròn điểm tổng
                  </label>
                  <SelectField
                    value={roundingStep}
                    onChange={setRoundingStep}
                    options={ROUNDING_OPTIONS}
                    size="sm"
                    className="mt-1 w-full"
                  />
                </div>
              </div>
            </div>

            {/* Criteria List */}
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold uppercase tracking-wide text-ink-secondary">
                  Các tiêu chí ({criteria.length})
                </label>
                <button
                  type="button"
                  onClick={() => setCriteria((c) => [...c, emptyCriterion()])}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-card px-2.5 py-1 text-xs font-semibold text-ink-secondary hover:bg-hover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm tiêu chí
                </button>
              </div>

              <div className="mt-2 space-y-2.5">
                {criteria.map((c, idx) => {
                  const pct = Math.round((getCriterionWeight(c) / totalWeight) * 100);
                  const levelsCount = (c.levels ?? []).length;
                  const isExpanded = Boolean(expandedLevels[idx]);

                  return (
                    <div
                      key={idx}
                      className="rounded-xl border border-line bg-subtle/70 p-2.5"
                    >
                      <div className="grid grid-cols-12 items-center gap-2">
                        <div className="col-span-12 flex items-center gap-1.5 sm:col-span-4">
                          <div className="flex shrink-0 flex-col">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveRow(idx, -1)}
                              className="rounded p-0.5 text-ink-subtle hover:bg-hover hover:text-ink-secondary disabled:opacity-25"
                              title="Đưa lên"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === criteria.length - 1}
                              onClick={() => moveRow(idx, 1)}
                              className="rounded p-0.5 text-ink-subtle hover:bg-hover hover:text-ink-secondary disabled:opacity-25"
                              title="Đưa xuống"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={c.name}
                            onChange={(e) => updateRow(idx, { name: e.target.value })}
                            placeholder="Tên tiêu chí"
                            className="min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs font-semibold"
                          />
                        </div>

                        <input
                          type="text"
                          value={c.description}
                          onChange={(e) =>
                            updateRow(idx, { description: e.target.value })
                          }
                          placeholder="Mô tả yêu cầu của tiêu chí..."
                          className="col-span-12 rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs sm:col-span-4"
                        />

                        <div className="col-span-4 sm:col-span-1">
                          <input
                            type="number"
                            step="0.5"
                            value={c.min_score}
                            onChange={(e) =>
                              updateRow(idx, {
                                min_score: parseNumberOr(e.target.value, 0),
                              })
                            }
                            title="Điểm tối thiểu"
                            placeholder="Min"
                            className="w-full rounded-lg border border-line bg-card px-2 py-1.5 text-xs"
                          />
                        </div>

                        <div className="col-span-4 sm:col-span-1">
                          <input
                            type="number"
                            step="0.5"
                            value={c.max_score}
                            onChange={(e) =>
                              updateRow(idx, {
                                max_score: parseNumberOr(e.target.value, 10),
                              })
                            }
                            title="Điểm tối đa"
                            placeholder="Max"
                            className="w-full rounded-lg border border-line bg-card px-2 py-1.5 text-xs"
                          />
                        </div>

                        <div className="col-span-3 flex items-center gap-1 sm:col-span-1">
                          <input
                            type="number"
                            step="1"
                            min="1"
                            value={getCriterionWeight(c)}
                            onChange={(e) =>
                              updateRow(idx, {
                                weight: Math.max(
                                  0.1,
                                  parseNumberOr(e.target.value, 1)
                                ),
                              })
                            }
                            title="Trọng số (dùng khi tính trung bình có trọng số)"
                            className="w-full rounded-lg border border-line bg-card px-1.5 py-1.5 text-xs"
                          />
                        </div>

                        <div className="col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setCriteria((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            disabled={criteria.length <= 1}
                            className="rounded p-1 text-ink-subtle hover:bg-hover hover:text-danger-text disabled:opacity-30"
                            title="Xóa tiêu chí"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Criterion sub-bar: Weight % badge & Level Descriptors toggle */}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-2 pl-6">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedLevels((prev) => ({
                                ...prev,
                                [idx]: !prev[idx],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-line bg-card px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-hover"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-3 w-3" />
                            ) : (
                              <ChevronRight className="h-3 w-3" />
                            )}
                            <Layers className="h-3 w-3 text-accent-text" />
                            Mô tả mức đạt ({levelsCount})
                          </button>

                          {levelsCount === 0 && (
                            <button
                              type="button"
                              onClick={() => applyLevelTemplate(idx)}
                              className="inline-flex items-center gap-1 rounded-md border border-accent-border bg-accent-soft/70 px-2 py-0.5 text-[11px] font-medium text-accent-text hover:bg-accent-soft-hover"
                            >
                              <Sparkles className="h-3 w-3" />
                              + Tạo nhanh 3 mức (Tốt / Đạt / Cần cố gắng)
                            </button>
                          )}
                        </div>

                        {scoringMode === "weighted_avg" && (
                          <span className="text-[11px] font-medium text-ink-muted">
                            Tỉ trọng quy đổi:{" "}
                            <strong className="text-accent-text">{pct}%</strong>
                          </span>
                        )}
                      </div>

                      {/* Expanded Level Descriptors */}
                      {isExpanded && (
                        <div className="mt-2 space-y-1.5 rounded-lg border border-line bg-card p-2.5 ml-6">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-ink-secondary">
                              Mô tả chi tiết từng mức điểm (giúp AI chấm sát tiêu chuẩn lớp)
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => applyLevelTemplate(idx)}
                                className="rounded border border-line px-2 py-0.5 text-[11px] font-medium text-ink-secondary hover:bg-hover"
                              >
                                Mẫu 3 mức
                              </button>
                              <button
                                type="button"
                                onClick={() => addLevel(idx)}
                                className="inline-flex items-center gap-1 rounded border border-accent-border bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text hover:bg-accent-soft-hover"
                              >
                                <Plus className="h-3 w-3" />
                                Thêm mức
                              </button>
                            </div>
                          </div>

                          {(c.levels ?? []).length === 0 ? (
                            <p className="py-2 text-center text-[11px] text-ink-subtle">
                              Chưa có mô tả mức nào. Bấm "Mẫu 3 mức" hoặc "Thêm mức".
                            </p>
                          ) : (
                            (c.levels ?? []).map((lv, lIdx) => (
                              <div
                                key={lIdx}
                                className="grid grid-cols-12 items-center gap-1.5"
                              >
                                <input
                                  type="text"
                                  value={lv.label}
                                  onChange={(e) =>
                                    updateLevel(idx, lIdx, { label: e.target.value })
                                  }
                                  placeholder="Nhãn (VD: Tốt)"
                                  className="col-span-4 rounded border border-line px-2 py-1 text-xs font-medium sm:col-span-3"
                                />
                                <input
                                  type="text"
                                  value={lv.score_range}
                                  onChange={(e) =>
                                    updateLevel(idx, lIdx, {
                                      score_range: e.target.value,
                                    })
                                  }
                                  placeholder="Khoảng (8.5–10)"
                                  className="col-span-4 rounded border border-line px-2 py-1 font-mono text-xs sm:col-span-2"
                                />
                                <input
                                  type="text"
                                  value={lv.description}
                                  onChange={(e) =>
                                    updateLevel(idx, lIdx, {
                                      description: e.target.value,
                                    })
                                  }
                                  placeholder="Mô tả biểu hiện để đạt mức này..."
                                  className="col-span-10 rounded border border-line px-2 py-1 text-xs sm:col-span-6"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeLevel(idx, lIdx)}
                                  className="col-span-2 flex justify-center rounded p-1 text-ink-subtle hover:bg-danger-soft hover:text-danger-text sm:col-span-1"
                                  title="Xóa mức"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {err && (
              <div className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger-text">
                ⚠️ {err}
              </div>
            )}
            {msg && (
              <div className="mt-3 rounded-lg bg-success-soft px-3 py-2 text-xs text-success-text">
                {msg}
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
              <div>
                {selected && (
                  <button
                    type="button"
                    onClick={() => setRightMode("detail")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-accent-border-strong bg-accent-soft px-3.5 py-2 text-xs font-semibold text-accent-text shadow-2xs transition hover:bg-accent-soft-hover"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Hủy &amp; Quay lại
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-line px-4 py-2 text-xs font-medium text-ink-secondary hover:bg-hover"
                >
                  Tạo mới từ đầu
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-bold text-inverse hover:bg-accent-hover disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving
                    ? "Đang lưu..."
                    : editingOriginalId
                    ? "Cập nhật Rubric"
                    : "Lưu Rubric mới"}
                </button>
              </div>
            </div>
          </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Xóa rubric tùy chỉnh "${deleteTarget?.name ?? ""}"?`}
        description="Rubric này sẽ bị xóa khỏi danh sách rubric tùy chỉnh."
        confirmLabel="Xóa rubric"
        onConfirm={() => {
          if (deleteTarget) void executeDelete(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
